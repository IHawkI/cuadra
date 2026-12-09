/**
 * Interpreta horarios escritos en texto libre o en tablas (de .docx / .pdf)
 * y los convierte en actividades + bloqueos para el generador.
 *
 * Formatos de texto reconocidos (una actividad por línea), por ejemplo:
 *   Matemáticas 2h Lun Mié Vie
 *   Inglés 1:30 h, 2 veces por semana
 *   Física lunes y jueves 8:00-10:00
 *   Turno mañana L-V 7:00 a 15:00
 *   Comida 14:00-15:00              -> bloqueo (descanso)
 *   Martes                           -> encabezado: las líneas siguientes son de ese día
 *   9:00 - 11:00 Química
 *   Servicios Web 0900-0959 MENDEZ SANCHEZ LUIS   -> hora fija (día flexible), grupo del profesor
 *
 * Tablas: cuadrícula con días en columnas, o tabla por columnas (Materia | Hora | Profesor | Días).
 * Cuando una materia aparece con varios profesores, cada uno es un "grupo" y el generador elige.
 */
import { COLORES } from './utils.js'

// ---------- normalización que conserva longitud (para mapear índices al original) ----------
const MAPA = { á: 'a', à: 'a', ä: 'a', â: 'a', é: 'e', è: 'e', ë: 'e', ê: 'e', í: 'i', ì: 'i', ï: 'i', î: 'i', ó: 'o', ò: 'o', ö: 'o', ô: 'o', ú: 'u', ù: 'u', ü: 'u', û: 'u', ñ: 'n' }
export const normalizar = (s) => s.toLowerCase().replace(/[áàäâéèëêíìïîóòöôúùüûñ]/g, (c) => MAPA[c])

const NOMBRES_DIA = [
  ['lunes', 'lun'],
  ['martes', 'mar'],
  ['miercoles', 'mie', 'mier'],
  ['jueves', 'jue'],
  ['viernes', 'vie'],
  ['sabado', 'sab'],
  ['domingo', 'dom'],
]
const LETRA_DIA = { l: 0, m: 1, x: 2, j: 3, v: 4, s: 5, d: 6 }
// Encabezados de documento que no son actividades ("Horario semestre 2026-1", "Grupo 3B")
const RUIDO = /\b(materias?|asignaturas?|horario|semestre|cuatrimestre|trimestre|ciclo|grupo|periodo|escuela|universidad|facultad|instituto|carrera|alumno|nombre|profesor|docente|matricula|pagina)\b/
const PALABRAS_BLOQUEO = /\b(comida|almuerzo|desayuno|cena|descanso|receso|recreo|break|lunch|pausa|libre)\b/

/** Índice de día para un token ("mié", "Miércoles", "MIE.") o -1. Con `corto` acepta "lu", "ma"... */
export function diaDeToken(token, corto = false) {
  const t = normalizar(token).replace(/[^a-z]/g, '')
  if (!t) return -1
  for (let i = 0; i < 7; i++) {
    if (NOMBRES_DIA[i].includes(t)) return i
    if (t.length >= 3 && NOMBRES_DIA[i][0].startsWith(t)) return i
  }
  if (corto && t.length === 2) {
    const dos = ['lu', 'ma', 'mi', 'ju', 'vi', 'sa', 'do']
    if (dos.includes(t)) return dos.indexOf(t)
  }
  return -1
}

const RX_DIA = '(lunes|lun|martes|mar|miercoles|mier|mie|jueves|jue|viernes|vie|sabado|sab|domingo|dom)\\.?'
const rangoDias = new RegExp(`\\b${RX_DIA}\\s*(?:-|–|a|al|hasta)\\s*${RX_DIA}(?![a-z])`, 'g')
const rangoLetras = /\b([lmxjvsd])\s*(?:-|–|a)\s*([lmxjvsd])\b/g
const unDia = new RegExp(`\\b${RX_DIA}(?![a-z])`, 'g')

// 8:00-10:00 · 8 a 10 hrs · 2pm-4pm · de 7.30 a 9 · 08:00 – 09:30
const rangoHoras =
  /(?:\bde\s+)?\b(\d{1,2})(?:[:.h](\d{2}))?\s*(a\.?\s?m\.?|p\.?\s?m\.?|hrs?\b|h\b)?\s*(?:-|–|—|a|hasta)\s*(\d{1,2})(?:[:.h](\d{2}))?\s*(a\.?\s?m\.?|p\.?\s?m\.?|hrs?\b|h\b)?/g

// "1h 30min", "2 horas y 15 min", "1h30" (sin unidad solo si son 2 dígitos, para no leer "1h 3 veces")
// 0900-0959 · 1400-1559 (24 h sin dos puntos). Se exigen minutos "redondos" para no leer años (2026-2027).
const rangoMilitar = /\b([01]?\d|2[0-3])([0-5]\d)\s*(?:-|–|—|a|hasta)\s*([01]?\d|2[0-4])([0-5]\d)\b/g

// "8:00-8:59" significa hasta las 9:00
const redondearFin = (fin) => (fin % 5 === 4 ? fin + 1 : fin)

function rangoMilitarDesdeMatch(m) {
  const [, h1, m1, h2, m2] = m
  if (Number(m1) % 5 !== 0 || ![0, 4].includes(Number(m2) % 5)) return null
  const inicio = Number(h1) * 60 + Number(m1)
  const fin = redondearFin(Number(h2) * 60 + Number(m2))
  if (fin <= inicio || fin - inicio > 16 * 60) return null
  return { inicio, fin }
}

/** Primer rango de horas válido en un texto normalizado: { rango, inicio, largo } o null. */
function buscarRango(n) {
  const candidatos = []
  for (const m of n.matchAll(rangoHoras)) {
    const r = rangoDesdeMatch(m)
    if (r) { candidatos.push({ rango: r, inicio: m.index, largo: m[0].length }); break }
  }
  for (const m of n.matchAll(rangoMilitar)) {
    const r = rangoMilitarDesdeMatch(m)
    if (r) { candidatos.push({ rango: r, inicio: m.index, largo: m[0].length }); break }
  }
  return candidatos.sort((a, b) => a.inicio - b.inicio)[0] ?? null
}

const duracionCompuesta = /\b(\d{1,2})\s*(?:h|hr|hrs|horas?)\s*(?:y\s*)?(?:(\d{1,2})\s*(?:m|min|mins|minutos)\b|(\d{2})(?!\d)(?!\s*(?:veces|sesiones|clases|dias|x)\b))/g
const duracionHoras = /\b(\d+(?:[.,]\d+)?)\s*(?:h|hr|hrs|horas?)\b/g
const duracionHM = /\b(\d{1,2}):(\d{2})\s*(?:h|hr|hrs|horas?)\b/g
const duracionMin = /\b(\d{1,3})\s*(?:min|mins|minutos)\b/g
const sesionesRx = /\b(\d{1,2})\s*(?:veces|sesiones|clases|dias|x)\s*(?:(?:por|a\s+la|al|\/)\s*)?(?:semana)?\b/g

function aMinutos(h, m, ampm) {
  let hora = Number(h)
  const min = Number(m || 0)
  const ap = ampm ? ampm.replace(/[^ap]/g, '') : ''
  if (ap === 'p' && hora < 12) hora += 12
  if (ap === 'a' && hora === 12) hora = 0
  return hora * 60 + min
}

/** Convierte "7:00 - 8:30" en {inicio, fin} o null. */
export function parsearRango(texto) {
  return buscarRango(normalizar(texto))?.rango ?? null
}

function rangoDesdeMatch(m) {
  const [, h1, m1, s1, h2, m2, s2] = m
  const sufijo1 = s1 && /[ap]/.test(s1) ? s1 : null
  const sufijo2 = s2 && /[ap]/.test(s2) ? s2 : null
  // Evita confundir "2 a 3 veces" con horas: exige minutos, am/pm o sufijo "h"
  if (!(m1 || m2 || s1 || s2)) return null
  if (Number(h1) > 24 || Number(h2) > 24) return null
  let inicio = aMinutos(h1, m1, sufijo1 || (sufijo2 && Number(h1) <= Number(h2) ? sufijo2 : null))
  let fin = redondearFin(aMinutos(h2, m2, sufijo2))
  if (!sufijo1 && !sufijo2) {
    // Formato 12 h sin am/pm: "1:00 - 3:00" por la tarde
    if (inicio < 7 * 60) inicio += 12 * 60
    if (fin <= inicio) fin += 12 * 60
  }
  if (fin <= inicio || fin - inicio > 16 * 60) return null
  return { inicio, fin }
}

/** Días mencionados en una línea: [0..6] o [] y los tramos [ini,fin] que ocupan. */
function extraerDias(n) {
  const dias = new Set()
  const tramos = []
  const marcar = (m) => tramos.push([m.index, m.index + m[0].length])

  for (const m of n.matchAll(rangoDias)) {
    const a = diaDeToken(m[1])
    const b = diaDeToken(m[2])
    if (a >= 0 && b >= 0) {
      for (let d = a; d !== (b + 1) % 7; d = (d + 1) % 7) dias.add(d)
      dias.add(b)
      marcar(m)
    }
  }
  for (const m of n.matchAll(rangoLetras)) {
    const a = LETRA_DIA[m[1]]
    const b = LETRA_DIA[m[2]]
    if (a < b) {
      for (let d = a; d <= b; d++) dias.add(d)
      marcar(m)
    }
  }
  for (const m of n.matchAll(unDia)) {
    if (tramos.some(([i, f]) => m.index >= i && m.index < f)) continue
    // "mar" puede ser parte de un nombre ("Mar Caribe"): solo cuenta si hay otro día o es la palabra completa
    dias.add(diaDeToken(m[1]))
    marcar(m)
  }
  return { dias: [...dias].sort((a, b) => a - b), tramos }
}

function borrarTramos(original, tramos) {
  const chars = original.split('')
  for (const [i, f] of tramos) for (let k = i; k < f; k++) chars[k] = ' '
  return chars.join('')
}

const RELLENO = /^(y|e|o|de|del|los|las|el|la|a|al|en|por|semana|semanal|cada|dias?|días?|duraci[oó]n|horario|veces)$/i

function limpiarNombre(s) {
  const palabras = s
    .replace(/[|•·*_#>\t]/g, ' ')
    .replace(/[,;:()[\]{}–—]+|\s-\s|^-|-$/g, ' ')
    .split(/\s+/)
    .filter(Boolean)
  // Quita conectores sueltos solo en los bordes ("Física los" -> "Física", conserva "Taller de lectura")
  while (palabras.length && RELLENO.test(palabras[0])) palabras.shift()
  while (palabras.length && RELLENO.test(palabras[palabras.length - 1])) palabras.pop()
  return palabras
    .filter((p, i, arr) => !(RELLENO.test(p) && RELLENO.test(arr[i + 1] ?? '')))
    .join(' ')
    .replace(/^[.\s]+|[.\s]+$/g, '')
}

/** Analiza una sola línea de texto. */
export function analizarLinea(linea) {
  const n = normalizar(linea)
  const tramos = []
  const hallado = buscarRango(n)
  const rango = hallado?.rango ?? null
  if (hallado) tramos.push([hallado.inicio, hallado.inicio + hallado.largo])

  const { dias, tramos: tramosDias } = extraerDias(n)
  tramos.push(...tramosDias)

  let duracion = null
  let sesiones = null
  const sinRango = borrarTramos(n, tramos)
  for (const [rx, calc] of [
    [duracionCompuesta, (m) => Number(m[1]) * 60 + Number(m[2] ?? m[3])],
    [duracionHM, (m) => Number(m[1]) * 60 + Number(m[2])],
    [duracionHoras, (m) => Math.round(parseFloat(m[1].replace(',', '.')) * 60)],
    [duracionMin, (m) => Number(m[1])],
  ]) {
    rx.lastIndex = 0
    const m = rx.exec(sinRango)
    if (m && duracion == null) {
      duracion = calc(m)
      tramos.push([m.index, m.index + m[0].length])
    }
  }
  sesionesRx.lastIndex = 0
  const ms = sesionesRx.exec(borrarTramos(n, tramos))
  if (ms) {
    sesiones = Number(ms[1])
    tramos.push([ms.index, ms.index + ms[0].length])
  }

  let nombre = limpiarNombre(borrarTramos(linea, tramos))
  // "Servicios Web MENDEZ SANCHEZ LUIS": las palabras finales en MAYÚSCULAS son el profesor
  let profesor = ''
  const conProfe = nombre.match(/^(.*[a-záéíóúñ].*?)\s+((?:[A-ZÁÉÍÓÚÑ][A-ZÁÉÍÓÚÑ.]+\s*){2,})$/)
  if (conProfe) {
    nombre = conProfe[1].trim()
    profesor = formatearPersona(conProfe[2])
  }
  const esBloqueo = PALABRAS_BLOQUEO.test(normalizar(nombre)) && nombre.split(' ').length <= 3
  return { nombre, dias, rango, duracion, sesiones, esBloqueo, profesor }
}

/** "MENDEZ - SANCHEZ LUIS YAEL" -> "Mendez Sanchez Luis Yael" */
export function formatearPersona(s) {
  return String(s ?? '')
    .replace(/\s+-\s+|\s+/g, ' ')
    .trim()
    .toLowerCase()
    .replace(/(^|\s)(\p{L})/gu, (_, e, l) => e + l.toUpperCase())
}

function clave(nombre) {
  return normalizar(nombre).replace(/[^a-z0-9]/g, '')
}

/** Agrupa piezas sueltas en actividades únicas y bloqueos. */
function consolidar(piezas) {
  const actividades = new Map()
  const bloqueos = []

  for (const p of piezas) {
    if (p.esBloqueo) {
      if (p.rango) {
        const existente = bloqueos.find((b) => b.inicio === p.rango.inicio && b.fin === p.rango.fin && clave(b.nombre) === clave(p.nombre))
        const dias = p.dias.length ? p.dias : [0, 1, 2, 3, 4]
        if (existente) existente.dias = [...new Set([...existente.dias, ...dias])].sort()
        else bloqueos.push({ nombre: p.nombre, dias, inicio: p.rango.inicio, fin: p.rango.fin })
      }
      continue
    }
    if (!p.nombre || p.nombre.length < 2 || !/[a-záéíóúñ]/i.test(p.nombre)) continue

    const k = clave(p.nombre)
    if (!actividades.has(k)) {
      actividades.set(k, {
        nombre: p.nombre.charAt(0).toUpperCase() + p.nombre.slice(1),
        color: COLORES[actividades.size % COLORES.length],
        duracion_min: 60,
        sesiones: 1,
        dias_permitidos: [0, 1, 2, 3, 4],
        franjas_bloqueadas: [],
        horarios_fijos: [],
        grupos: [],
        _diasMencionados: new Set(),
      })
    }
    const a = actividades.get(k)
    p.dias.forEach((d) => a._diasMencionados.add(d))

    // Hora conocida pero sin día, o con profesor: es una sesión de un grupo (el generador elige el grupo y el día)
    if (p.rango && (!p.dias.length || p.profesor)) {
      const etiqueta = p.profesor || ''
      let g = a.grupos.find((x) => x.profesor === etiqueta)
      if (!g) a.grupos.push((g = { profesor: etiqueta, sesiones: [] }))
      for (const dia of p.dias.length ? p.dias : [null]) {
        if (!g.sesiones.some((x) => x.dia === dia && x.inicio === p.rango.inicio && x.fin === p.rango.fin)) {
          g.sesiones.push({ dia, inicio: p.rango.inicio, fin: p.rango.fin })
        }
      }
      continue
    }

    if (p.rango && p.dias.length) {
      for (const dia of p.dias) {
        if (!a.horarios_fijos.some((f) => f.dia === dia && f.inicio === p.rango.inicio)) {
          a.horarios_fijos.push({ dia, inicio: p.rango.inicio, fin: p.rango.fin })
        }
      }
      a.duracion_min = p.rango.fin - p.rango.inicio
    } else {
      if (p.duracion) a.duracion_min = p.duracion
      else if (p.rango) a.duracion_min = p.rango.fin - p.rango.inicio
      if (p.sesiones) a.sesiones = p.sesiones
      else if (p.dias.length) a.sesiones = p.dias.length
    }
  }

  // Fusiona bloques fijos contiguos del mismo día (celdas de tabla de 1 h seguidas)
  const lista = [...actividades.values()].map(({ _diasMencionados, ...a }) => {
    if (_diasMencionados.size) a.dias_permitidos = [..._diasMencionados].sort((x, y) => x - y)
    if (a.horarios_fijos.length) {
      const orden = a.horarios_fijos.sort((x, y) => x.dia - y.dia || x.inicio - y.inicio)
      const unidos = []
      for (const f of orden) {
        const prev = unidos[unidos.length - 1]
        if (prev && prev.dia === f.dia && prev.fin === f.inicio) prev.fin = f.fin
        else unidos.push({ ...f })
      }
      a.horarios_fijos = unidos
      a.sesiones = unidos.length
      a.duracion_min = Math.max(...unidos.map((u) => u.fin - u.inicio))
      a.dias_permitidos = [...new Set(unidos.map((u) => u.dia))].sort((x, y) => x - y)
    }
    if (a.grupos.length) {
      a.grupos.forEach((g, i) => {
        g.sesiones.sort((x, y) => (x.dia ?? -1) - (y.dia ?? -1) || x.inicio - y.inicio)
        if (!g.profesor) g.profesor = a.grupos.length > 1 ? `Grupo ${i + 1}` : ''
      })
      // Un solo grupo con todos los días conocidos = horario fijo normal
      if (a.grupos.length === 1 && a.grupos[0].sesiones.every((x) => x.dia != null)) {
        a.horarios_fijos.push(...a.grupos[0].sesiones)
        a.grupos = []
        a.sesiones = a.horarios_fijos.length
        a.duracion_min = Math.max(...a.horarios_fijos.map((u) => u.fin - u.inicio))
      } else {
        const todas = a.grupos.flatMap((g) => g.sesiones)
        a.sesiones = Math.max(...a.grupos.map((g) => g.sesiones.length))
        a.duracion_min = Math.max(...todas.map((x) => x.fin - x.inicio))
        const conDia = todas.filter((x) => x.dia != null).map((x) => x.dia)
        if (conDia.length === todas.length) a.dias_permitidos = [...new Set(conDia)].sort((x, y) => x - y)
      }
    }
    a.sesiones = Math.min(Math.max(1, a.sesiones), 21)
    a.duracion_min = Math.min(Math.max(5, a.duracion_min), 1440)
    return a
  })
  return { actividades: lista, bloqueos }
}

/** Texto libre (lo que el usuario escribe o el texto plano de un PDF/DOCX). */
export function parsearTexto(texto) {
  const piezas = []
  let diasContexto = []
  for (const cruda of texto.split(/\r?\n/)) {
    const linea = cruda.trim()
    if (!linea) continue
    const p = analizarLinea(linea)

    // Una línea que solo trae días ("MARTES") cambia el contexto para las siguientes
    if (p.dias.length && !p.rango && !p.duracion && (!p.nombre || p.nombre.length < 2)) {
      diasContexto = p.dias
      continue
    }
    if (!p.dias.length && p.rango && diasContexto.length) p.dias = diasContexto
    if (!p.nombre && !p.rango) continue
    // Línea "desnuda" (sin días, horas ni duración): se descarta si parece encabezado o frase larga
    const desnuda = !p.dias.length && !p.rango && !p.duracion && !p.sesiones
    if (desnuda && (RUIDO.test(normalizar(linea)) || p.nombre.split(' ').length > 6)) continue
    piezas.push(p)
  }
  return consolidar(piezas)
}

/**
 * Tabla tipo "cuadrícula escolar": una fila de encabezado con días y una columna con horas.
 * `filas` es string[][]. También acepta la tabla transpuesta (días en la primera columna).
 */
const COLUMNAS = {
  nombre: /^(materias?|asignaturas?|actividad(es)?|nombre|cursos?|clases?|unidad de aprendizaje|uea|modulo|turno)$/,
  hora: /^(horas?|horarios?)$/,
  inicio: /^(inicio|hora (de )?inicio|entrada|desde)$/,
  fin: /^(fin|termino|hora (de )?(fin|termino)|salida|hasta)$/,
  profesor: /^(profesor(a|es)?|docentes?|maestr[oa]s?|catedratico|titular|instructor)$/,
  dias: /^(dias?)$/,
  grupo: /^(grupos?|seccion|nrc|secuencia|clave)$/,
}

/** Mapea un encabezado ["Materia","Hora","Profesor"] a {nombre:0, hora:1, profesor:2}, o null. */
export function columnasDeEncabezado(celdas) {
  const mapa = {}
  celdas.forEach((c, i) => {
    const t = normalizar(String(c)).replace(/[^a-z ]/g, '').replace(/\s+/g, ' ').trim()
    for (const [clave, rx] of Object.entries(COLUMNAS)) if (rx.test(t) && mapa[clave] == null) mapa[clave] = i
  })
  return mapa.nombre != null && (mapa.hora != null || mapa.inicio != null) ? mapa : null
}

function parsearTablaColumnas(filas, idx, col) {
  const piezas = []
  const celda = (fila, k) => (col[k] != null ? String(fila[col[k]] ?? '').replace(/\s+/g, ' ').trim() : '')
  for (const fila of filas.slice(idx + 1)) {
    const nombre = limpiarNombre(celda(fila, 'nombre'))
    if (!nombre) continue
    const horaTxt = celda(fila, 'hora') || [celda(fila, 'inicio'), celda(fila, 'fin')].filter(Boolean).join(' - ')
    const info = analizarLinea(`${horaTxt} ${celda(fila, 'dias')}`)
    const grupo = celda(fila, 'grupo')
    const profesor = formatearPersona(celda(fila, 'profesor')) || (grupo ? `Grupo ${grupo}` : '')
    piezas.push({
      nombre,
      dias: info.dias,
      rango: info.rango,
      duracion: info.rango ? null : info.duracion,
      sesiones: null,
      profesor,
      esBloqueo: PALABRAS_BLOQUEO.test(normalizar(nombre)) && nombre.split(' ').length <= 3,
    })
  }
  return consolidar(piezas)
}

export function parsearTabla(filas) {
  const piezas = []
  // Tabla por columnas (Materia | Hora | Profesor ...)
  for (let i = 0; i < Math.min(filas.length, 10); i++) {
    const col = columnasDeEncabezado(filas[i])
    if (col) return parsearTablaColumnas(filas, i, col)
  }
  const idxEncabezado = filas.findIndex((f) => f.filter((c) => diaDeToken(c.trim(), true) >= 0 && c.trim().length <= 12).length >= 2)

  if (idxEncabezado === -1) {
    // ¿Transpuesta? Días en la primera columna, horas en la primera fila
    const primeraCol = filas.map((f) => f[0] ?? '')
    if (primeraCol.filter((c) => diaDeToken(c.trim(), true) >= 0).length >= 2) {
      const ancho = Math.max(...filas.map((f) => f.length))
      const t = Array.from({ length: ancho }, (_, c) => filas.map((f) => f[c] ?? ''))
      return parsearTabla(t)
    }
    return parsearTexto(filas.map((f) => f.join('  ')).join('\n'))
  }

  const encabezado = filas[idxEncabezado]
  const colDia = encabezado.map((c) => (c.trim().length <= 12 ? diaDeToken(c.trim(), true) : -1))

  const filasHora = filas.slice(idxEncabezado + 1).map((fila) => {
    const idxHora = fila.findIndex((c, i) => colDia[i] < 0 && parsearRango(c))
    const rango = idxHora >= 0 ? parsearRango(fila[idxHora]) : null
    const inicioSolo = idxHora < 0 ? fila.find((c, i) => colDia[i] < 0 && /^\s*\d{1,2}[:.]\d{2}/.test(c)) : null
    return { fila, rango, inicioSolo }
  })

  filasHora.forEach((fh, i) => {
    let rango = fh.rango
    if (!rango && fh.inicioSolo) {
      // Solo hora de inicio: el fin es el inicio de la siguiente fila (o +60 min)
      const ini = analizarLinea(fh.inicioSolo + ' - 23:59')
      const sig = filasHora[i + 1]?.inicioSolo || filasHora[i + 1]?.rango
      const inicio = ini.rango?.inicio
      if (inicio != null) {
        let fin = inicio + 60
        if (typeof sig === 'string') fin = parsearRango(sig + ' - 23:59')?.inicio ?? fin
        else if (sig) fin = sig.inicio
        rango = { inicio, fin: fin > inicio ? fin : inicio + 60 }
      }
    }
    if (!rango) return

    fh.fila.forEach((celda, c) => {
      const dia = colDia[c]
      const texto = celda.replace(/\s+/g, ' ').trim()
      if (dia < 0 || !texto || texto === '-' || parsearRango(texto)) return
      const info = analizarLinea(texto)
      const nombre = info.nombre || texto
      piezas.push({
        nombre,
        dias: [dia],
        rango,
        duracion: null,
        sesiones: null,
        esBloqueo: PALABRAS_BLOQUEO.test(normalizar(nombre)) && nombre.split(' ').length <= 3,
      })
    })
  })
  return consolidar(piezas)
}

/** Une varios resultados (p. ej. varias tablas en un .docx). */
export function fusionarResultados(...resultados) {
  const piezas = []
  for (const r of resultados) {
    for (const a of r.actividades) {
      for (const g of a.grupos ?? []) {
        for (const x of g.sesiones) {
          piezas.push({ nombre: a.nombre, dias: x.dia == null ? [] : [x.dia], rango: { inicio: x.inicio, fin: x.fin }, profesor: g.profesor, esBloqueo: false })
        }
      }
      if (a.grupos?.length) continue
      if (a.horarios_fijos.length) {
        for (const f of a.horarios_fijos) piezas.push({ nombre: a.nombre, dias: [f.dia], rango: { inicio: f.inicio, fin: f.fin }, esBloqueo: false })
      } else {
        piezas.push({ nombre: a.nombre, dias: a.dias_permitidos, rango: null, duracion: a.duracion_min, sesiones: a.sesiones, esBloqueo: false })
      }
    }
    for (const b of r.bloqueos) piezas.push({ nombre: b.nombre, dias: b.dias, rango: { inicio: b.inicio, fin: b.fin }, esBloqueo: true })
  }
  return consolidar(piezas)
}
