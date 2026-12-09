import { NavLink, Outlet } from 'react-router-dom'
import { CalendarDays, Wallet, LogOut, Download } from 'lucide-react'
import { useAuth } from '../context/AuthContext.jsx'
import { cx } from '../lib/utils.js'
import { useInstalarApp } from '../lib/instalar.js'

const SECCIONES = [
  { a: '/horarios', etiqueta: 'Horarios', icono: CalendarDays },
  { a: '/gastos', etiqueta: 'Gastos', icono: Wallet },
]

export function Logo({ className }) {
  return (
    <div className={cx('flex items-center gap-2.5', className)}>
      <svg viewBox="0 0 32 32" className="size-8">
        <rect width="32" height="32" rx="8" fill="#0f766e" />
        <g fill="#fff">
          <rect x="7" y="7" width="8" height="8" rx="2" />
          <rect x="17" y="7" width="8" height="8" rx="2" opacity=".6" />
          <rect x="7" y="17" width="8" height="8" rx="2" opacity=".6" />
          <rect x="17" y="17" width="8" height="8" rx="2" />
        </g>
      </svg>
      <span className="text-lg font-semibold tracking-tight">Cuadra</span>
    </div>
  )
}

export default function Layout() {
  const { usuario, cerrarSesion } = useAuth()
  const nombre = usuario?.user_metadata?.nombre || usuario?.email
  const instalar = useInstalarApp()

  return (
    <div className="min-h-full md:flex">
      {/* Barra lateral (escritorio) */}
      <aside className="sticky top-0 hidden h-screen w-60 shrink-0 flex-col border-r border-slate-200 bg-white p-4 md:flex">
        <Logo className="px-2 py-1" />
        <nav className="mt-8 flex flex-col gap-1">
          {SECCIONES.map(({ a, etiqueta, icono: Icono }) => (
            <NavLink
              key={a}
              to={a}
              className={({ isActive }) =>
                cx(
                  'flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition',
                  isActive ? 'bg-marca-50 text-marca-700' : 'text-slate-600 hover:bg-slate-50',
                )
              }
            >
              <Icono className="size-5" />
              {etiqueta}
            </NavLink>
          ))}
        </nav>
        <div className="mt-auto border-t border-slate-100 pt-4">
          {instalar && (
            <button
              onClick={instalar}
              className="mb-2 flex w-full items-center gap-3 rounded-xl bg-marca-50 px-3 py-2.5 text-sm font-medium text-marca-700 hover:bg-marca-100"
            >
              <Download className="size-5" /> Instalar app
            </button>
          )}
          <p className="truncate px-3 text-xs text-slate-500" title={nombre}>{nombre}</p>
          <button
            onClick={cerrarSesion}
            className="mt-2 flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm text-slate-600 hover:bg-slate-50"
          >
            <LogOut className="size-5" /> Cerrar sesión
          </button>
        </div>
      </aside>

      {/* Encabezado (móvil) */}
      <header className="pt-seguro sticky top-0 z-30 flex items-center justify-between border-b border-slate-200 bg-white/90 px-4 py-3 backdrop-blur md:hidden">
        <Logo />
        <div className="flex items-center gap-1">
          {instalar && (
            <button onClick={instalar} className="flex items-center gap-1.5 rounded-lg bg-marca-50 px-3 py-1.5 text-sm font-medium text-marca-700">
              <Download className="size-4" /> Instalar
            </button>
          )}
          <button onClick={cerrarSesion} className="rounded-lg p-2 text-slate-500 hover:bg-slate-100" aria-label="Cerrar sesión">
            <LogOut className="size-5" />
          </button>
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 pt-4 pb-28 sm:px-6 md:py-8">
        <Outlet />
      </main>

      {/* Navegación inferior fija (móvil) */}
      <nav className="pb-seguro fixed inset-x-0 bottom-0 z-30 border-t border-slate-200 bg-white md:hidden">
        <div className="grid grid-cols-2">
          {SECCIONES.map(({ a, etiqueta, icono: Icono }) => (
            <NavLink
              key={a}
              to={a}
              className={({ isActive }) =>
                cx('flex flex-col items-center gap-1 py-2.5 text-xs font-medium', isActive ? 'text-marca-700' : 'text-slate-500')
              }
            >
              <Icono className="size-6" />
              {etiqueta}
            </NavLink>
          ))}
        </div>
      </nav>
    </div>
  )
}
