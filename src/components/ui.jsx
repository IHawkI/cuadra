import { useEffect } from 'react'
import { X, Loader2 } from 'lucide-react'
import { cx, DIAS } from '../lib/utils.js'

const VARIANTES = {
  primario: 'bg-marca-700 text-white hover:bg-marca-800 disabled:bg-marca-700/50',
  secundario: 'bg-white text-slate-700 ring-1 ring-slate-200 hover:bg-slate-50',
  fantasma: 'text-slate-600 hover:bg-slate-100',
  peligro: 'bg-white text-red-600 ring-1 ring-red-200 hover:bg-red-50',
}

export function Boton({ variante = 'primario', cargando, className, children, icono: Icono, ...props }) {
  return (
    <button
      className={cx(
        'inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-medium transition active:scale-[.98] disabled:cursor-not-allowed',
        VARIANTES[variante],
        className,
      )}
      disabled={cargando || props.disabled}
      {...props}
    >
      {cargando ? <Loader2 className="size-4 animate-spin" /> : Icono && <Icono className="size-4" />}
      {children}
    </button>
  )
}

export function Campo({ etiqueta, children, ayuda, className }) {
  return (
    <label className={cx('block', className)}>
      <span className="mb-1 block text-xs font-medium text-slate-600">{etiqueta}</span>
      {children}
      {ayuda && <span className="mt-1 block text-xs text-slate-400">{ayuda}</span>}
    </label>
  )
}

export const claseInput =
  'w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 outline-none transition focus:border-marca-500 focus:ring-2 focus:ring-marca-100'

export function Tarjeta({ className, children, ...props }) {
  return (
    <section className={cx('rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-200/70 sm:p-5', className)} {...props}>
      {children}
    </section>
  )
}

export function Modal({ abierto, alCerrar, titulo, children, ancho = 'max-w-lg' }) {
  useEffect(() => {
    if (!abierto) return
    const esc = (e) => e.key === 'Escape' && alCerrar()
    window.addEventListener('keydown', esc)
    document.body.style.overflow = 'hidden'
    return () => {
      window.removeEventListener('keydown', esc)
      document.body.style.overflow = ''
    }
  }, [abierto, alCerrar])

  if (!abierto) return null
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/40 backdrop-blur-sm sm:items-center sm:p-4" onClick={alCerrar}>
      <div
        className={cx('pb-seguro max-h-[92vh] w-full overflow-y-auto rounded-t-3xl bg-white shadow-xl sm:rounded-3xl', ancho)}
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
      >
        <header className="sticky top-0 z-10 flex items-center justify-between border-b border-slate-100 bg-white px-5 py-4">
          <h2 className="text-base font-semibold">{titulo}</h2>
          <button onClick={alCerrar} className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100" aria-label="Cerrar">
            <X className="size-5" />
          </button>
        </header>
        <div className="p-5">{children}</div>
      </div>
    </div>
  )
}

/** Selector de días Lun–Dom con chips. */
export function SelectorDias({ valor, onChange }) {
  const alternar = (d) => onChange(valor.includes(d) ? valor.filter((x) => x !== d) : [...valor, d].sort((a, b) => a - b))
  return (
    <div className="flex flex-wrap gap-1.5">
      {DIAS.map((d, i) => (
        <button
          type="button"
          key={d}
          onClick={() => alternar(i)}
          className={cx(
            'h-9 min-w-11 rounded-lg px-2 text-sm font-medium transition',
            valor.includes(i) ? 'bg-marca-700 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200',
          )}
        >
          {d}
        </button>
      ))}
    </div>
  )
}

export function Aviso({ tipo = 'info', children }) {
  const estilos = {
    info: 'bg-sky-50 text-sky-800 ring-sky-200',
    error: 'bg-red-50 text-red-700 ring-red-200',
    ok: 'bg-emerald-50 text-emerald-800 ring-emerald-200',
    alerta: 'bg-amber-50 text-amber-800 ring-amber-200',
  }
  return <div className={cx('rounded-xl px-3.5 py-2.5 text-sm ring-1', estilos[tipo])}>{children}</div>
}

export function Cargando() {
  return (
    <div className="flex justify-center py-10 text-slate-400">
      <Loader2 className="size-6 animate-spin" />
    </div>
  )
}
