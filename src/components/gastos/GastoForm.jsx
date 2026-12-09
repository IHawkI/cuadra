import { useState } from 'react'
import { Plus } from 'lucide-react'
import { Boton, Campo, Tarjeta, claseInput } from '../ui.jsx'
import { CATEGORIAS, cx, hoyISO } from '../../lib/utils.js'

/** Registro rápido de un gasto. */
export default function GastoForm({ fechaDefecto, alGuardar }) {
  const inicial = () => ({ monto: '', descripcion: '', categoria: 'Comida', fecha: fechaDefecto ?? hoyISO(), tipo: 'Variable' })
  const [g, setG] = useState(inicial)
  const [enviando, setEnviando] = useState(false)
  const set = (k, v) => setG((p) => ({ ...p, [k]: v }))

  async function enviar(e) {
    e.preventDefault()
    const monto = Number(String(g.monto).replace(/[$,\s]/g, ''))
    if (!(monto > 0)) return
    setEnviando(true)
    const ok = await alGuardar({ ...g, monto, descripcion: g.descripcion.trim() })
    setEnviando(false)
    if (ok) setG({ ...inicial(), categoria: g.categoria, fecha: g.fecha, tipo: g.tipo })
  }

  return (
    <Tarjeta>
      <h2 className="mb-3 font-semibold">Registrar gasto</h2>
      <form onSubmit={enviar} className="space-y-3">
        <div className="relative">
          <span className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-lg text-slate-400">$</span>
          <input
            inputMode="decimal"
            required
            placeholder="0.00"
            value={g.monto}
            onChange={(e) => set('monto', e.target.value.replace(/[^\d.,]/g, ''))}
            className={cx(claseInput, 'py-3 pl-7 pr-14 text-2xl font-semibold sm:text-2xl')}
            aria-label="Monto en pesos"
          />
          <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-xs font-medium text-slate-400">MXN</span>
        </div>

        <input className={claseInput} placeholder="Descripción (ej. Súper de la semana)" value={g.descripcion} onChange={(e) => set('descripcion', e.target.value)} maxLength={200} />

        <div className="flex flex-wrap gap-1.5">
          {CATEGORIAS.map((c) => (
            <button
              type="button"
              key={c.id}
              onClick={() => set('categoria', c.id)}
              className={cx(
                'rounded-full px-3 py-1.5 text-xs font-medium ring-1 transition',
                g.categoria === c.id ? 'text-white ring-transparent' : 'bg-white text-slate-600 ring-slate-200',
              )}
              style={g.categoria === c.id ? { background: c.color } : undefined}
            >
              {c.id}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-2 gap-3">
          <Campo etiqueta="Fecha">
            <input type="date" className={claseInput} value={g.fecha} onChange={(e) => set('fecha', e.target.value)} required />
          </Campo>
          <Campo etiqueta="Tipo">
            <div className="grid grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1">
              {['Fijo', 'Variable'].map((t) => (
                <button
                  type="button"
                  key={t}
                  onClick={() => set('tipo', t)}
                  className={cx('rounded-lg py-1.5 text-sm font-medium', g.tipo === t ? 'bg-white shadow-sm' : 'text-slate-500')}
                >
                  {t}
                </button>
              ))}
            </div>
          </Campo>
        </div>

        <Boton type="submit" icono={Plus} cargando={enviando} className="w-full">
          Agregar gasto
        </Boton>
      </form>
    </Tarjeta>
  )
}
