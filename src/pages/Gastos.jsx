import { useEffect, useMemo, useState } from 'react'
import { ChevronLeft, ChevronRight, Pencil, Trash2, Check, X } from 'lucide-react'
import { supabase } from '../lib/supabase.js'
import { useAuth } from '../context/AuthContext.jsx'
import { CATEGORIAS, MESES, cx, formatoMXN, hoyISO } from '../lib/utils.js'
import { Aviso, Cargando, Tarjeta, claseInput } from '../components/ui.jsx'
import GastoForm from '../components/gastos/GastoForm.jsx'
import GraficaCategorias from '../components/gastos/GraficaCategorias.jsx'

const pad = (n) => String(n).padStart(2, '0')
const colorCat = Object.fromEntries(CATEGORIAS.map((c) => [c.id, c.color]))

export default function Gastos() {
  const { usuario } = useAuth()
  const [ahora] = useState(() => new Date())
  const [periodo, setPeriodo] = useState({ anio: ahora.getFullYear(), mes: ahora.getMonth() + 1 })
  const [gastos, setGastos] = useState([])
  const [presupuesto, setPresupuesto] = useState(null) // { monto, heredado }
  const [cargando, setCargando] = useState(true)
  const [error, setError] = useState('')
  const [editandoPres, setEditandoPres] = useState(false)
  const [montoPres, setMontoPres] = useState('')

  const { anio, mes } = periodo
  const desde = `${anio}-${pad(mes)}-01`
  const hasta = mes === 12 ? `${anio + 1}-01-01` : `${anio}-${pad(mes + 1)}-01`
  const esMesActual = anio === ahora.getFullYear() && mes === ahora.getMonth() + 1

  useEffect(() => {
    let vigente = true
    ;(async () => {
      setCargando(true)
      const [g, p] = await Promise.all([
        supabase.from('gastos').select('*').gte('fecha', desde).lt('fecha', hasta).order('fecha', { ascending: false }).order('created_at', { ascending: false }),
        // Presupuesto del mes o, si no existe, el más reciente anterior
        supabase
          .from('presupuestos')
          .select('*')
          .or(`anio.lt.${anio},and(anio.eq.${anio},mes.lte.${mes})`)
          .order('anio', { ascending: false })
          .order('mes', { ascending: false })
          .limit(1),
      ])
      if (!vigente) return
      if (g.error || p.error) setError((g.error || p.error).message)
      setGastos(g.data ?? [])
      const fila = p.data?.[0]
      setPresupuesto(fila ? { monto: Number(fila.monto), heredado: !(fila.anio === anio && fila.mes === mes) } : null)
      setCargando(false)
    })()
    return () => {
      vigente = false
    }
  }, [anio, mes, desde, hasta])

  const cambiarMes = (delta) => {
    const d = new Date(anio, mes - 1 + delta, 1)
    setPeriodo({ anio: d.getFullYear(), mes: d.getMonth() + 1 })
  }

  async function agregarGasto(g) {
    setError('')
    const { data, error } = await supabase.from('gastos').insert(g).select().single()
    if (error) {
      setError(error.message)
      return false
    }
    if (data.fecha >= desde && data.fecha < hasta) {
      setGastos((prev) => [data, ...prev].sort((a, b) => b.fecha.localeCompare(a.fecha)))
    }
    return true
  }

  async function borrarGasto(id) {
    if (!confirm('¿Eliminar este gasto?')) return
    const { error } = await supabase.from('gastos').delete().eq('id', id)
    if (error) return setError(error.message)
    setGastos((prev) => prev.filter((g) => g.id !== id))
  }

  async function guardarPresupuesto(e) {
    e.preventDefault()
    const monto = Number(String(montoPres).replace(/[$,\s]/g, ''))
    if (!(monto >= 0)) return
    const { error } = await supabase
      .from('presupuestos')
      .upsert({ user_id: usuario.id, anio, mes, monto }, { onConflict: 'user_id,anio,mes' })
    if (error) return setError(error.message)
    setPresupuesto({ monto, heredado: false })
    setEditandoPres(false)
  }

  const resumen = useMemo(() => {
    const total = gastos.reduce((s, g) => s + Number(g.monto), 0)
    const fijos = gastos.filter((g) => g.tipo === 'Fijo').reduce((s, g) => s + Number(g.monto), 0)
    return { total, fijos, variables: total - fijos }
  }, [gastos])

  const pct = presupuesto?.monto ? (resumen.total / presupuesto.monto) * 100 : 0
  const colorBarra = pct >= 100 ? 'bg-red-500' : pct >= 80 ? 'bg-amber-500' : 'bg-marca-600'
  const restante = (presupuesto?.monto ?? 0) - resumen.total

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Gastos del mes</h1>
          <p className="text-sm text-slate-500">Registra en segundos y mira a dónde se va tu dinero.</p>
        </div>
        {/* Filtro mes/año */}
        <div className="flex items-center gap-1 rounded-xl bg-white p-1 ring-1 ring-slate-200">
          <button onClick={() => cambiarMes(-1)} className="rounded-lg p-2 hover:bg-slate-100" aria-label="Mes anterior">
            <ChevronLeft className="size-4" />
          </button>
          <select value={mes} onChange={(e) => setPeriodo({ anio, mes: Number(e.target.value) })} className="rounded-lg bg-transparent py-1.5 text-sm font-medium outline-none">
            {MESES.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}
          </select>
          <select value={anio} onChange={(e) => setPeriodo({ anio: Number(e.target.value), mes })} className="rounded-lg bg-transparent py-1.5 text-sm font-medium outline-none">
            {Array.from({ length: 7 }, (_, i) => ahora.getFullYear() - 5 + i).map((a) => <option key={a}>{a}</option>)}
          </select>
          <button onClick={() => cambiarMes(1)} className="rounded-lg p-2 hover:bg-slate-100" aria-label="Mes siguiente">
            <ChevronRight className="size-4" />
          </button>
        </div>
      </header>

      {error && <Aviso tipo="error">{error}</Aviso>}

      <div className="grid gap-5 lg:grid-cols-[360px_minmax(0,1fr)]">
        <div className="space-y-5">
          <GastoForm key={`${anio}-${mes}`} fechaDefecto={esMesActual ? hoyISO() : desde} alGuardar={agregarGasto} />
        </div>

        <div className="space-y-5">
          {/* Resumen + presupuesto */}
          <Tarjeta>
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-sm text-slate-500">Gastado en {MESES[mes - 1].toLowerCase()}</p>
                <p className="text-3xl font-semibold tracking-tight tabular-nums">{formatoMXN(resumen.total)}</p>
              </div>
              {!editandoPres ? (
                <button
                  onClick={() => {
                    setMontoPres(presupuesto?.monto ?? '')
                    setEditandoPres(true)
                  }}
                  className="flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium text-marca-700 hover:bg-marca-50"
                >
                  <Pencil className="size-3.5" /> {presupuesto ? 'Presupuesto' : 'Fijar presupuesto'}
                </button>
              ) : (
                <form onSubmit={guardarPresupuesto} className="flex items-center gap-1">
                  <input autoFocus inputMode="decimal" className={cx(claseInput, 'w-28 py-1.5')} value={montoPres} onChange={(e) => setMontoPres(e.target.value)} placeholder="$ MXN" />
                  <button className="rounded-lg p-2 text-marca-700 hover:bg-marca-50" aria-label="Guardar presupuesto"><Check className="size-4" /></button>
                  <button type="button" onClick={() => setEditandoPres(false)} className="rounded-lg p-2 text-slate-400 hover:bg-slate-100" aria-label="Cancelar"><X className="size-4" /></button>
                </form>
              )}
            </div>

            {presupuesto?.monto ? (
              <div className="mt-4">
                <div className="h-3 overflow-hidden rounded-full bg-slate-100">
                  <div className={cx('h-full rounded-full transition-all', colorBarra)} style={{ width: `${Math.min(pct, 100)}%` }} />
                </div>
                <div className="mt-2 flex justify-between text-xs text-slate-500">
                  <span>{pct.toFixed(0)}% de {formatoMXN(presupuesto.monto)}{presupuesto.heredado && ' (del mes anterior)'}</span>
                  <span className={cx('font-medium', restante < 0 ? 'text-red-600' : 'text-slate-700')}>
                    {restante < 0 ? `Excedido ${formatoMXN(-restante)}` : `Quedan ${formatoMXN(restante)}`}
                  </span>
                </div>
              </div>
            ) : (
              <p className="mt-3 text-xs text-slate-400">Define un presupuesto mensual para ver tu avance.</p>
            )}

            <div className="mt-4 grid grid-cols-2 gap-3">
              <div className="rounded-xl bg-slate-50 p-3">
                <p className="text-xs text-slate-500">Gastos fijos</p>
                <p className="font-semibold tabular-nums">{formatoMXN(resumen.fijos)}</p>
              </div>
              <div className="rounded-xl bg-slate-50 p-3">
                <p className="text-xs text-slate-500">Gastos variables</p>
                <p className="font-semibold tabular-nums">{formatoMXN(resumen.variables)}</p>
              </div>
            </div>
          </Tarjeta>

          <Tarjeta>
            <h2 className="mb-4 font-semibold">Distribución por categoría</h2>
            {cargando ? <Cargando /> : <GraficaCategorias gastos={gastos} />}
          </Tarjeta>

          <Tarjeta>
            <h2 className="mb-2 font-semibold">Movimientos ({gastos.length})</h2>
            {cargando ? (
              <Cargando />
            ) : !gastos.length ? (
              <p className="py-6 text-center text-sm text-slate-400">No hay gastos registrados en este mes.</p>
            ) : (
              <ul className="divide-y divide-slate-100">
                {gastos.map((g) => (
                  <li key={g.id} className="flex items-center gap-3 py-2.5">
                    <span className="size-2.5 shrink-0 rounded-full" style={{ background: colorCat[g.categoria] }} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">{g.descripcion || g.categoria}</p>
                      <p className="text-xs text-slate-500">
                        {new Date(`${g.fecha}T12:00:00`).toLocaleDateString('es-MX', { day: 'numeric', month: 'short' })} · {g.categoria} · {g.tipo}
                      </p>
                    </div>
                    <span className="text-sm font-semibold tabular-nums">{formatoMXN(g.monto)}</span>
                    <button onClick={() => borrarGasto(g.id)} className="rounded-lg p-2 text-slate-300 hover:bg-red-50 hover:text-red-600" aria-label="Eliminar gasto">
                      <Trash2 className="size-4" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </Tarjeta>
        </div>
      </div>
    </div>
  )
}
