/**
 * Extrae un horario desde un archivo .docx, .pdf o de texto.
 * Las librerías pesadas se cargan bajo demanda para no inflar el bundle inicial.
 */
import { parsearTexto, parsearTabla, fusionarResultados, diaDeToken, columnasDeEncabezado } from './parser.js'

export const FORMATOS_ACEPTADOS = '.docx,.pdf,.txt,.md,.csv'

export async function importarArchivo(file) {
  const ext = file.name.split('.').pop().toLowerCase()
  if (ext === 'docx') return importarDocx(file)
  if (ext === 'pdf') return importarPdf(file)
  if (['txt', 'md', 'csv'].includes(ext)) {
    const texto = await file.text()
    if (ext === 'csv') return parsearTabla(texto.split(/\r?\n/).filter(Boolean).map((l) => l.split(/[,;\t]/)))
    return parsearTexto(texto)
  }
  if (ext === 'doc') throw new Error('El formato .doc antiguo no es compatible. Guárdalo como .docx o PDF.')
  throw new Error(`Formato .${ext} no compatible. Usa .docx, .pdf o .txt`)
}

// ---------------------------------------------------------------- DOCX
async function importarDocx(file) {
  const mammoth = (await import('mammoth/mammoth.browser.js')).default
  const { value: html } = await mammoth.convertToHtml({ arrayBuffer: await file.arrayBuffer() })
  const doc = new DOMParser().parseFromString(html, 'text/html')

  const resultados = []
  for (const tabla of doc.querySelectorAll('table')) {
    resultados.push(parsearTabla(tablaHtmlAMatriz(tabla)))
    tabla.remove()
  }
  // Texto fuera de tablas: cada párrafo/elemento de lista es una línea
  const lineas = [...doc.body.querySelectorAll('p, li, h1, h2, h3, h4, h5, h6')].map((el) => el.textContent.trim())
  const texto = lineas.filter(Boolean).join('\n')
  if (texto) resultados.push(parsearTexto(texto))

  return verificar(fusionarResultados(...resultados))
}

/** Convierte una <table> en string[][] respetando rowspan/colspan (celdas combinadas). */
export function tablaHtmlAMatriz(tabla) {
  const matriz = []
  const filas = [...tabla.querySelectorAll('tr')].filter((tr) => tr.closest('table') === tabla)
  filas.forEach((tr, r) => {
    matriz[r] ??= []
    let c = 0
    for (const td of [...tr.children].filter((el) => /^(TD|TH)$/i.test(el.tagName))) {
      while (matriz[r][c] !== undefined) c++
      const texto = td.textContent.replace(/\s+/g, ' ').trim()
      const rs = Number(td.getAttribute('rowspan')) || 1
      const cs = Number(td.getAttribute('colspan')) || 1
      for (let i = 0; i < rs; i++) {
        matriz[r + i] ??= []
        for (let j = 0; j < cs; j++) matriz[r + i][c + j] = texto
      }
      c += cs
    }
  })
  return matriz.map((f) => Array.from(f, (v) => v ?? ''))
}

// ---------------------------------------------------------------- PDF
async function importarPdf(file) {
  const pdfjs = await import('pdfjs-dist')
  const worker = await import('pdfjs-dist/build/pdf.worker.min.mjs?url')
  pdfjs.GlobalWorkerOptions.workerSrc = worker.default

  const pdf = await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise
  const resultados = []
  let textoPlano = ''

  for (let p = 1; p <= pdf.numPages; p++) {
    const pagina = await pdf.getPage(p)
    const { items } = await pagina.getTextContent()
    const piezas = items
      .filter((it) => it.str && it.str.trim())
      .map((it) => ({ texto: it.str.trim(), x: it.transform[4], y: it.transform[5], ancho: it.width || 0 }))
    if (!piezas.length) continue

    const filas = agruparFilas(piezas)
    const tabla = reconstruirTabla(filas)
    if (tabla) resultados.push(parsearTabla(tabla))
    else textoPlano += filas.map((f) => f.map((i) => i.texto).join(' ')).join('\n') + '\n'
  }
  if (textoPlano.trim()) resultados.push(parsearTexto(textoPlano))
  if (!resultados.length) throw new Error('El PDF no contiene texto seleccionable (¿es una imagen escaneada?). Escribe el horario a mano en la pestaña "Texto".')
  return verificar(fusionarResultados(...resultados))
}

/** Agrupa fragmentos de texto en renglones según su coordenada Y. */
export function agruparFilas(piezas) {
  const orden = [...piezas].sort((a, b) => b.y - a.y || a.x - b.x)
  const filas = []
  for (const it of orden) {
    const fila = filas.find((f) => Math.abs(f.y - it.y) <= 3)
    if (fila) fila.items.push(it)
    else filas.push({ y: it.y, items: [it] })
  }
  return filas.map((f) => f.items.sort((a, b) => a.x - b.x))
}

/**
 * Si hay un renglón con 2+ nombres de día, lo usa como encabezado de columnas y
 * asigna cada fragmento a la columna de día más cercana. Las horas van en la columna 0.
 */
export function reconstruirTabla(filas) {
  return tablaPorColumnas(filas) ?? tablaPorDias(filas)
}

/**
 * Encabezado tipo "Materia | Hora | Profesor": cada fragmento va a la última columna
 * cuyo encabezado empieza a su izquierda (las columnas suelen estar alineadas a la izquierda).
 */
function tablaPorColumnas(filas) {
  const idx = filas.findIndex((f) => columnasDeEncabezado(f.map((i) => i.texto)))
  if (idx === -1) return null
  const encabezado = filas[idx]
  const col = columnasDeEncabezado(encabezado.map((i) => i.texto))
  const TOLERANCIA = 15

  const matriz = [encabezado.map((i) => i.texto)]
  for (const fila of filas.slice(idx + 1)) {
    const celdas = Array(encabezado.length).fill('')
    for (const it of fila) {
      let k = 0
      encabezado.forEach((h, j) => { if (h.x <= it.x + TOLERANCIA) k = j })
      celdas[k] = (celdas[k] ? celdas[k] + ' ' : '') + it.texto
    }
    // Renglón sin nombre ni hora = continuación de la fila de arriba (texto partido en 2 líneas)
    const claveHora = col.hora ?? col.inicio
    const anterior = matriz[matriz.length - 1]
    if (!celdas[col.nombre] && !celdas[claveHora] && matriz.length > 1) {
      celdas.forEach((t, k) => { if (t) anterior[k] = (anterior[k] ? anterior[k] + ' ' : '') + t })
    } else {
      matriz.push(celdas)
    }
  }
  return matriz
}

/** Cuadrícula con días en columnas: asigna cada fragmento a la columna de día más cercana. */
function tablaPorDias(filas) {
  const idx = filas.findIndex((f) => f.filter((i) => diaDeToken(i.texto, true) >= 0 && i.texto.length <= 12).length >= 2)
  if (idx === -1) return null

  const encabezado = filas[idx].filter((i) => diaDeToken(i.texto, true) >= 0)
  const columnas = encabezado.map((i) => ({ centro: i.x + i.ancho / 2, texto: i.texto }))
  const mitadPrimera = columnas[0].centro - (columnas[1].centro - columnas[0].centro) / 2

  const matriz = [['Hora', ...columnas.map((c) => c.texto)]]
  for (const fila of filas.slice(idx + 1)) {
    const celdas = Array(columnas.length + 1).fill('')
    for (const it of fila) {
      const centro = it.x + it.ancho / 2
      let col = 0
      if (centro >= mitadPrimera) {
        let mejor = Infinity
        columnas.forEach((c, k) => {
          const d = Math.abs(c.centro - centro)
          if (d < mejor) { mejor = d; col = k + 1 }
        })
      }
      celdas[col] = (celdas[col] ? celdas[col] + ' ' : '') + it.texto
    }
    // Renglón sin hora = continuación del nombre de la celda de arriba (texto en 2 líneas)
    const anterior = matriz[matriz.length - 1]
    if (!celdas[0] && matriz.length > 1) {
      celdas.forEach((t, k) => { if (t) anterior[k] = (anterior[k] ? anterior[k] + ' ' : '') + t })
    } else {
      matriz.push(celdas)
    }
  }
  return matriz
}

function verificar(resultado) {
  if (!resultado.actividades.length && !resultado.bloqueos.length) {
    throw new Error('No se encontraron actividades en el archivo. Revisa que incluya nombres, días u horas.')
  }
  return resultado
}
