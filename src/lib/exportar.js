/** Exporta un nodo del DOM a PNG o PDF. Librerías cargadas bajo demanda. */

function nombreArchivo(nombre, ext) {
  const base = (nombre || 'horario').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^\w-]+/g, '-').toLowerCase()
  return `${base}.${ext}`
}

async function capturar(nodo) {
  const { toPng } = await import('html-to-image')
  return toPng(nodo, { pixelRatio: 2, backgroundColor: '#ffffff', cacheBust: true })
}

function descargar(url, archivo) {
  const a = document.createElement('a')
  a.href = url
  a.download = archivo
  document.body.appendChild(a)
  a.click()
  a.remove()
}

export async function exportarImagen(nodo, nombre) {
  descargar(await capturar(nodo), nombreArchivo(nombre, 'png'))
}

export async function exportarPdf(nodo, nombre) {
  const [dataUrl, { jsPDF }] = await Promise.all([capturar(nodo), import('jspdf')])
  const img = new Image()
  img.src = dataUrl
  await img.decode()

  const pdf = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' })
  const anchoPag = pdf.internal.pageSize.getWidth()
  const altoPag = pdf.internal.pageSize.getHeight()
  const margen = 10
  const escala = Math.min((anchoPag - margen * 2) / img.width, (altoPag - margen * 2) / img.height)
  const w = img.width * escala
  const h = img.height * escala
  pdf.addImage(dataUrl, 'PNG', (anchoPag - w) / 2, margen, w, h)
  pdf.save(nombreArchivo(nombre, 'pdf'))
}
