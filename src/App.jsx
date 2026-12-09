import { lazy, Suspense } from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'
import { useAuth } from './context/AuthContext.jsx'
import { supabaseConfigurado } from './lib/supabase.js'
import Layout from './components/Layout.jsx'
import Auth from './pages/Auth.jsx'
import { Cargando } from './components/ui.jsx'

const Horarios = lazy(() => import('./pages/Horarios.jsx'))
const Gastos = lazy(() => import('./pages/Gastos.jsx'))

function Protegida({ children }) {
  const { usuario, cargando } = useAuth()
  if (cargando) return <Cargando />
  return usuario ? children : <Navigate to="/login" replace />
}

export default function App() {
  if (!supabaseConfigurado) return <FaltaConfiguracion />

  return (
    <Suspense fallback={<Cargando />}>
      <Routes>
        <Route path="/login" element={<Auth modo="login" />} />
        <Route path="/registro" element={<Auth modo="registro" />} />
        <Route
          element={
            <Protegida>
              <Layout />
            </Protegida>
          }
        >
          <Route path="/horarios" element={<Horarios />} />
          <Route path="/gastos" element={<Gastos />} />
        </Route>
        <Route path="*" element={<Navigate to="/horarios" replace />} />
      </Routes>
    </Suspense>
  )
}

function FaltaConfiguracion() {
  return (
    <div className="flex min-h-full items-center justify-center p-6">
      <div className="max-w-md rounded-2xl bg-white p-6 shadow-sm ring-1 ring-slate-200">
        <h1 className="text-lg font-semibold">Falta configurar Supabase</h1>
        <ol className="mt-3 list-decimal space-y-1.5 pl-5 text-sm text-slate-600">
          <li>Crea un proyecto en supabase.com</li>
          <li>Ejecuta <code className="rounded bg-slate-100 px-1">schema.sql</code> en el SQL Editor</li>
          <li>
            Copia la URL y la <em>anon key</em> en el archivo <code className="rounded bg-slate-100 px-1">.env</code>
          </li>
          <li>Reinicia <code className="rounded bg-slate-100 px-1">npm run dev</code></li>
        </ol>
      </div>
    </div>
  )
}
