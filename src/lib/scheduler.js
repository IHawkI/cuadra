/**
 * Generador automático de horarios.
 *
 * Entrada:
 *  - actividades: [{ id, nombre, color, duracion_min, sesiones, dias_permitidos:number[],
 *                    franjas_bloqueadas:[{dias,inicio,fin}], horarios_fijos:[{dia,inicio,fin}] }]
 *  - opciones: { horaInicio, horaFin, bloqueos:[{nombre,dias,inicio,fin}], minimizarHuecos, paso, intentos }
 *
 * Estrategia: primero se colocan los bloques fijos (importados o definidos a mano);
 * después cada sesión flexible se coloca de forma voraz en el hueco de menor costo.
 * Se repite con distintos órdenes aleatorios y se queda con la mejor solución
 * (menos sesiones sin colocar, menos horas muertas o mejor reparto).
 */

const solapa = (a1, a2, b1, b2) => a1 < b2 && b1 < a2

function solapeMin(a1, a2, b1, b2) {
  return Math.max(0, Math.min(a2, b2) - Math.max(a1, b1))
}

/** Minutos muertos en un día: huecos entre bloques que no son descansos programados. */
export function huecosDelDia(bloquesDia, bloqueosDia = []) {
  const orden = [...bloquesDia].sort((a, b) => a.inicio - b.inicio)
  let total = 0
  for (let i = 1; i < orden.length; i++) {
    const ini = orden[i - 1].fin
    const fin = orden[i].inicio
    if (fin <= ini) continue
    const descanso = bloqueosDia.reduce((s, b) => s + solapeMin(ini, fin, b.inicio, b.fin), 0)
    total += Math.max(0, fin - ini - descanso)
  }
  return total
}

export function horasMuertas(bloques, bloqueos = []) {
  let total = 0
  for (let d = 0; d < 7; d++) {
    total += huecosDelDia(
      bloques.filter((b) => b.dia === d),
      bloqueos.filter((b) => b.dias?.includes(d)),
    )
  }
  return total
}

function barajar(arr, rnd) {
  const a = [...arr]
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

function intento(actividades, op, rnd) {
  const { horaInicio, horaFin, bloqueos, minimizarHuecos, paso } = op
  const porDia = Array.from({ length: 7 }, () => [])
  const bloqueosDia = Array.from({ length: 7 }, (_, d) => bloqueos.filter((b) => b.dias?.includes(d)))
  const bloques = []
  const conflictos = []
  const noColocadas = []

  const agregar = (act, dia, inicio, fin, fijo) => {
    const b = { actividadId: act.id, nombre: act.nombre, color: act.color, dia, inicio, fin, fijo }
    porDia[dia].push(b)
    bloques.push(b)
  }

  // 1) Bloques fijos
  for (const act of actividades) {
    for (const f of act.horarios_fijos ?? []) {
      const choque = porDia[f.dia].find((o) => solapa(f.inicio, f.fin, o.inicio, o.fin))
      if (choque) conflictos.push({ nombre: act.nombre, con: choque.nombre, dia: f.dia, inicio: f.inicio, fin: f.fin })
      else agregar(act, f.dia, f.inicio, f.fin, true)
    }
  }

  // 2) Sesiones flexibles: las más restringidas primero
  let sesiones = actividades
    .filter((a) => !(a.horarios_fijos?.length))
    .flatMap((a) => Array.from({ length: Math.max(1, a.sesiones || 1) }, () => a))
  if (rnd) sesiones = barajar(sesiones, rnd)
  sesiones.sort((a, b) => {
    const da = (a.dias_permitidos?.length || 7) - (b.dias_permitidos?.length || 7)
    return da !== 0 ? da : b.duracion_min - a.duracion_min
  })

  for (const act of sesiones) {
    const dur = act.duracion_min
    const dias = act.dias_permitidos?.length ? act.dias_permitidos : [0, 1, 2, 3, 4]
    const propias = act.franjas_bloqueadas ?? []
    let mejor = null

    for (const dia of dias) {
      const ocupados = porDia[dia]
      const mismaAct = ocupados.filter((o) => o.actividadId === act.id).length
      const cargaDia = ocupados.reduce((s, o) => s + (o.fin - o.inicio), 0)
      const huecosAntes = huecosDelDia(ocupados, bloqueosDia[dia])

      for (let t = horaInicio; t + dur <= horaFin; t += paso) {
        const fin = t + dur
        if (ocupados.some((o) => solapa(t, fin, o.inicio, o.fin))) continue
        if (bloqueosDia[dia].some((b) => solapa(t, fin, b.inicio, b.fin))) continue
        if (propias.some((b) => b.dias?.includes(dia) && solapa(t, fin, b.inicio, b.fin))) continue

        let costo = mismaAct * 600 // repartir la misma materia en días distintos
        if (minimizarHuecos) {
          const despues = huecosDelDia([...ocupados, { inicio: t, fin }], bloqueosDia[dia])
          costo += (despues - huecosAntes) * 2 + (t - horaInicio) * 0.02
        } else {
          costo += cargaDia * 0.5 + (t - horaInicio) * 0.02
        }
        if (rnd) costo += rnd() * 4

        if (!mejor || costo < mejor.costo) mejor = { dia, inicio: t, fin, costo }
      }
    }

    if (mejor) agregar(act, mejor.dia, mejor.inicio, mejor.fin, false)
    else noColocadas.push({ id: act.id, nombre: act.nombre })
  }

  const muertas = horasMuertas(bloques, bloqueos)
  const cargas = porDia.map((d) => d.reduce((s, o) => s + (o.fin - o.inicio), 0))
  const desbalance = Math.max(...cargas) - Math.min(...cargas.filter((_, i) => i < 5))
  const costo =
    (noColocadas.length + conflictos.length) * 100000 +
    (minimizarHuecos ? muertas * 10 : desbalance)

  return { bloques, noColocadas, conflictos, horasMuertas: muertas, costo }
}

/** Pseudo-aleatorio determinista para que el mismo input dé el mismo horario. */
function mulberry32(semilla) {
  let a = semilla >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export function generarHorario(actividades, opciones = {}) {
  const op = {
    horaInicio: 420,
    horaFin: 1320,
    bloqueos: [],
    minimizarHuecos: true,
    paso: 15,
    intentos: 80,
    semilla: 1,
    ...opciones,
  }
  const rnd = mulberry32(op.semilla)
  let mejor = intento(actividades, op, null)
  for (let i = 1; i < op.intentos; i++) {
    const r = intento(actividades, op, rnd)
    if (r.costo < mejor.costo) mejor = r
  }
  mejor.bloques.sort((a, b) => a.dia - b.dia || a.inicio - b.inicio)
  return mejor
}
