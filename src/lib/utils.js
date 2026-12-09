export const DIAS = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom']
export const DIAS_LARGOS = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo']

export const COLORES = [
  '#0f766e', '#2563eb', '#7c3aed', '#db2777', '#ea580c',
  '#ca8a04', '#16a34a', '#0891b2', '#9333ea', '#dc2626',
  '#4f46e5', '#65a30d',
]

export const CATEGORIAS = [
  { id: 'Comida', color: '#ea580c' },
  { id: 'Transporte', color: '#2563eb' },
  { id: 'Servicios', color: '#7c3aed' },
  { id: 'Hogar', color: '#0f766e' },
  { id: 'Ocio', color: '#db2777' },
  { id: 'Salud', color: '#16a34a' },
  { id: 'Otros', color: '#64748b' },
]

export const MESES = [
  'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
  'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre',
]

/** 495 -> "08:15" */
export function minAHora(min) {
  const h = Math.floor(min / 60)
  const m = min % 60
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`
}

/** "08:15" -> 495 */
export function horaAMin(hhmm) {
  const [h, m] = String(hhmm).split(':').map(Number)
  return (h || 0) * 60 + (m || 0)
}

/** 90 -> "1 h 30 min" */
export function duracionTexto(min) {
  const h = Math.floor(min / 60)
  const m = min % 60
  if (!h) return `${m} min`
  return m ? `${h} h ${m} min` : `${h} h`
}

const mxn = new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN' })
export const formatoMXN = (n) => mxn.format(Number(n) || 0)

/** Fecha local en formato YYYY-MM-DD (sin desfase UTC). */
export function hoyISO() {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

export function colorSiguiente(usados = []) {
  return COLORES.find((c) => !usados.includes(c)) ?? COLORES[usados.length % COLORES.length]
}

export function cx(...clases) {
  return clases.filter(Boolean).join(' ')
}

/** "Mié 09:00" o "09:00" si el día es flexible. */
export const sesionTexto = (x) => `${x.dia != null ? `${DIAS[x.dia]} ` : ''}${minAHora(x.inicio)}–${minAHora(x.fin)}`
