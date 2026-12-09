import { useState } from 'react'
import { Link, Navigate } from 'react-router-dom'
import { Mail, Lock, User } from 'lucide-react'
import { useAuth } from '../context/AuthContext.jsx'
import { Boton, Aviso, claseInput } from '../components/ui.jsx'
import { Logo } from '../components/Layout.jsx'

const MENSAJES = {
  'Invalid login credentials': 'Correo o contraseña incorrectos.',
  'Email not confirmed': 'Confirma tu correo antes de iniciar sesión (revisa tu bandeja).',
  'User already registered': 'Ya existe una cuenta con ese correo.',
}

export default function Auth({ modo }) {
  const { usuario, iniciarSesion, registrarse } = useAuth()
  const esRegistro = modo === 'registro'
  const [form, setForm] = useState({ nombre: '', email: '', password: '' })
  const [error, setError] = useState('')
  const [info, setInfo] = useState('')
  const [enviando, setEnviando] = useState(false)

  if (usuario) return <Navigate to="/horarios" replace />

  const cambiar = (e) => setForm({ ...form, [e.target.name]: e.target.value })

  async function enviar(e) {
    e.preventDefault()
    setError('')
    setInfo('')
    if (esRegistro && form.password.length < 6) return setError('La contraseña debe tener al menos 6 caracteres.')
    setEnviando(true)
    const { data, error } = esRegistro
      ? await registrarse(form.email.trim(), form.password, form.nombre.trim())
      : await iniciarSesion(form.email.trim(), form.password)
    setEnviando(false)
    if (error) return setError(MENSAJES[error.message] ?? error.message)
    if (esRegistro && !data.session) setInfo('Cuenta creada. Te enviamos un correo para confirmarla.')
  }

  return (
    <div className="pt-seguro flex min-h-full items-center justify-center bg-gradient-to-b from-marca-50 to-slate-50 px-4 py-10">
      <div className="w-full max-w-sm">
        <Logo className="mb-8 justify-center" />
        <div className="rounded-3xl bg-white p-6 shadow-sm ring-1 ring-slate-200/70">
          <h1 className="text-xl font-semibold">{esRegistro ? 'Crea tu cuenta' : 'Bienvenido de nuevo'}</h1>
          <p className="mt-1 text-sm text-slate-500">
            {esRegistro ? 'Organiza tu semana y tus gastos en un solo lugar.' : 'Inicia sesión para continuar.'}
          </p>

          <form onSubmit={enviar} className="mt-6 space-y-3">
            {esRegistro && (
              <IconoInput icono={User}>
                <input name="nombre" placeholder="Tu nombre" value={form.nombre} onChange={cambiar} className={`${claseInput} pl-10`} autoComplete="name" />
              </IconoInput>
            )}
            <IconoInput icono={Mail}>
              <input name="email" type="email" required placeholder="correo@ejemplo.com" value={form.email} onChange={cambiar} className={`${claseInput} pl-10`} autoComplete="email" />
            </IconoInput>
            <IconoInput icono={Lock}>
              <input
                name="password"
                type="password"
                required
                placeholder="Contraseña"
                value={form.password}
                onChange={cambiar}
                className={`${claseInput} pl-10`}
                autoComplete={esRegistro ? 'new-password' : 'current-password'}
              />
            </IconoInput>

            {error && <Aviso tipo="error">{error}</Aviso>}
            {info && <Aviso tipo="ok">{info}</Aviso>}

            <Boton type="submit" cargando={enviando} className="w-full">
              {esRegistro ? 'Registrarme' : 'Iniciar sesión'}
            </Boton>
          </form>
        </div>
        <p className="mt-6 text-center text-sm text-slate-500">
          {esRegistro ? '¿Ya tienes cuenta? ' : '¿No tienes cuenta? '}
          <Link to={esRegistro ? '/login' : '/registro'} className="font-medium text-marca-700 hover:underline">
            {esRegistro ? 'Inicia sesión' : 'Regístrate'}
          </Link>
        </p>
      </div>
    </div>
  )
}

function IconoInput({ icono: Icono, children }) {
  return (
    <div className="relative">
      <Icono className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-slate-400" />
      {children}
    </div>
  )
}
