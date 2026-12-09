import { forwardRef, useMemo, useState } from 'react'
import { Lock } from 'lucide-react'
import { DIAS, DIAS_LARGOS, minAHora, cx } from '../../lib/utils.js'

const PX_HORA = 56

function rangoVisible(bloques, bloqueos) {
  const todos = [...bloques, ...bloqueos]
  if (!todos.length) return { min: 7 * 60, max: 15 * 60 }
  const min = Math.floor(Math.min(...todos.map((b) => b.inicio)) / 60) * 60
  const max = Math.ceil(Math.max(...todos.map((b) => b.fin)) / 60) * 60
  return { min, max: Math.max(max, min + 60) }
}

function diasVisibles(bloques) {
  const dias = [0, 1, 2, 3, 4]
  if (bloques.some((b) => b.dia === 5)) dias.push(5)
  if (bloques.some((b) => b.dia === 6)) dias.push(5, 6)
  return [...new Set(dias)]
}

/** Cuadrícula semanal: días en columnas, horas en filas. */
export const Cuadricula = forwardRef(function Cuadricula({ bloques, bloqueos = [], titulo, className }, ref) {
  const { min, max } = rangoVisible(bloques, bloqueos)
  const dias = diasVisibles(bloques)
  const horas = Array.from({ length: (max - min) / 60 }, (_, i) => min + i * 60)
  const alto = ((max - min) / 60) * PX_HORA
  const y = (m) => ((m - min) / 60) * PX_HORA

  return (
    <div ref={ref} className={cx('bg-white', className)}>
      {titulo && <h3 className="px-1 pb-3 text-lg font-semibold">{titulo}</h3>}
      <div className="grid" style={{ gridTemplateColumns: `52px repeat(${dias.length}, minmax(0, 1fr))` }}>
        <div />
        {dias.map((d) => (
          <div key={d} className="border-b border-slate-200 pb-2 text-center text-xs font-semibold tracking-wide text-slate-500 uppercase">
            {DIAS[d]}
          </div>
        ))}

        <div className="relative" style={{ height: alto }}>
          {horas.map((h) => (
            <span key={h} className="absolute right-2 -translate-y-1/2 text-[11px] text-slate-400" style={{ top: y(h) }}>
              {minAHora(h)}
            </span>
          ))}
        </div>

        {dias.map((d) => (
          <div key={d} className="relative border-l border-slate-100" style={{ height: alto }}>
            {horas.map((h) => (
              <div key={h} className="absolute inset-x-0 border-t border-slate-100" style={{ top: y(h) }} />
            ))}
            {bloqueos
              .filter((b) => b.dias?.includes(d))
              .map((b, i) => (
                <div
                  key={`bq${i}`}
                  className="absolute inset-x-0.5 flex items-center justify-center rounded-md text-[10px] text-slate-400"
                  style={{
                    top: y(b.inicio),
                    height: y(b.fin) - y(b.inicio),
                    background: 'repeating-linear-gradient(45deg,#f1f5f9,#f1f5f9 6px,#e2e8f0 6px,#e2e8f0 7px)',
                  }}
                >
                  {b.nombre}
                </div>
              ))}
            {bloques
              .filter((b) => b.dia === d)
              .map((b, i) => (
                <div
                  key={i}
                  className="absolute inset-x-1 overflow-hidden rounded-lg px-2 py-1 text-white shadow-sm"
                  style={{ top: y(b.inicio) + 1, height: y(b.fin) - y(b.inicio) - 2, background: b.color }}
                  title={`${b.nombre} · ${minAHora(b.inicio)}–${minAHora(b.fin)}${b.profesor ? ` · ${b.profesor}` : ''}`}
                >
                  <p className="truncate text-xs leading-tight font-semibold">{b.nombre}</p>
                  {b.fin - b.inicio >= 45 && (
                    <p className="text-[10px] leading-tight opacity-90">
                      {minAHora(b.inicio)}–{minAHora(b.fin)}
                    </p>
                  )}
                  {b.profesor && b.fin - b.inicio >= 90 && <p className="mt-0.5 truncate text-[10px] leading-tight opacity-80">{b.profesor}</p>}
                </div>
              ))}
          </div>
        ))}
      </div>
    </div>
  )
})

/** Vista móvil: pestañas por día con la lista de bloques. */
function PestanasDia({ bloques, bloqueos }) {
  const [dia, setDia] = useState(() => (new Date().getDay() + 6) % 7)

  const items = useMemo(
    () =>
      [
        ...bloques.filter((b) => b.dia === dia).map((b) => ({ ...b, tipo: 'act' })),
        ...bloqueos.filter((b) => b.dias?.includes(dia)).map((b) => ({ ...b, tipo: 'bloqueo' })),
      ].sort((a, b) => a.inicio - b.inicio),
    [bloques, bloqueos, dia],
  )

  return (
    <div>
      <div className="-mx-1 flex gap-1 overflow-x-auto pb-2">
        {DIAS.map((d, i) => {
          const n = bloques.filter((b) => b.dia === i).length
          return (
            <button
              key={d}
              onClick={() => setDia(i)}
              className={cx(
                'flex min-w-12 flex-1 flex-col items-center rounded-xl py-2 text-xs font-medium transition',
                dia === i ? 'bg-marca-700 text-white' : 'bg-slate-100 text-slate-600',
              )}
            >
              {d}
              <span className={cx('mt-0.5 text-[10px]', dia === i ? 'text-white/80' : 'text-slate-400')}>{n || '·'}</span>
            </button>
          )
        })}
      </div>

      <h3 className="mt-3 mb-2 text-sm font-semibold text-slate-500">{DIAS_LARGOS[dia]}</h3>
      {!items.length && <p className="py-8 text-center text-sm text-slate-400">Día libre</p>}
      <ol className="space-y-2">
        {items.map((b, i) =>
          b.tipo === 'act' ? (
            <li key={i} className="flex items-stretch gap-3 rounded-xl bg-white p-3 ring-1 ring-slate-200">
              <span className="w-1.5 rounded-full" style={{ background: b.color }} />
              <div className="flex-1">
                <p className="font-medium">{b.nombre}</p>
                <p className="text-sm text-slate-500">
                  {minAHora(b.inicio)} – {minAHora(b.fin)}
                </p>
                {b.profesor && <p className="text-xs text-slate-400">{b.profesor}</p>}
              </div>
              {b.fijo && <Lock className="size-4 self-center text-slate-300" />}
            </li>
          ) : (
            <li key={i} className="rounded-xl bg-slate-100 px-3 py-2 text-sm text-slate-500">
              {b.nombre} · {minAHora(b.inicio)} – {minAHora(b.fin)}
            </li>
          ),
        )}
      </ol>
    </div>
  )
}

/** Cuadrícula en escritorio, pestañas en celular. */
export default function VistaHorario({ bloques, bloqueos }) {
  return (
    <>
      <div className="hidden md:block">
        <Cuadricula bloques={bloques} bloqueos={bloqueos} />
      </div>
      <div className="md:hidden">
        <PestanasDia bloques={bloques} bloqueos={bloqueos} />
      </div>
    </>
  )
}
