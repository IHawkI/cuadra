import { CATEGORIAS, formatoMXN } from '../../lib/utils.js'

/** Dona SVG + leyenda con montos y porcentajes por categoría. */
export default function GraficaCategorias({ gastos }) {
  const total = gastos.reduce((s, g) => s + Number(g.monto), 0)
  const datos = CATEGORIAS.map((c) => ({
    ...c,
    monto: gastos.filter((g) => g.categoria === c.id).reduce((s, g) => s + Number(g.monto), 0),
  }))
    .filter((d) => d.monto > 0)
    .sort((a, b) => b.monto - a.monto)

  if (!total) return <p className="py-10 text-center text-sm text-slate-400">Sin gastos este mes.</p>

  const R = 40
  const C = 2 * Math.PI * R
  const SEP = datos.length > 1 ? 1.5 : 0 // separación entre segmentos
  const offsets = datos.map((_, i) => datos.slice(0, i).reduce((s, d) => s + (d.monto / total) * C, 0))

  return (
    <div className="flex flex-col items-center gap-5 sm:flex-row sm:items-center">
      <div className="relative size-44 shrink-0">
        <svg viewBox="0 0 100 100" className="size-full -rotate-90">
          <circle cx="50" cy="50" r={R} fill="none" stroke="#f1f5f9" strokeWidth="14" />
          {datos.map((d, i) => {
            const largo = (d.monto / total) * C
            return (
              <circle
                key={d.id}
                cx="50"
                cy="50"
                r={R}
                fill="none"
                stroke={d.color}
                strokeWidth="14"
                strokeDasharray={`${Math.max(0, largo - SEP)} ${C}`}
                strokeDashoffset={-offsets[i]}
              >
                <title>{`${d.id}: ${formatoMXN(d.monto)}`}</title>
              </circle>
            )
          })}
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span className="text-xs text-slate-500">Total</span>
          <span className="text-sm font-semibold">{formatoMXN(total)}</span>
        </div>
      </div>

      <ul className="w-full space-y-2">
        {datos.map((d) => {
          const pct = (d.monto / total) * 100
          return (
            <li key={d.id}>
              <div className="flex items-center justify-between text-sm">
                <span className="flex items-center gap-2">
                  <span className="size-2.5 rounded-full" style={{ background: d.color }} />
                  {d.id}
                </span>
                <span className="tabular-nums text-slate-600">
                  {formatoMXN(d.monto)} <span className="text-xs text-slate-400">· {pct.toFixed(0)}%</span>
                </span>
              </div>
              <div className="mt-1 h-1.5 rounded-full bg-slate-100">
                <div className="h-full rounded-full" style={{ width: `${pct}%`, background: d.color }} />
              </div>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
