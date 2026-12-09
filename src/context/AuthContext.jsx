import { createContext, useContext, useEffect, useState } from 'react'
import { supabase } from '../lib/supabase.js'

const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const [sesion, setSesion] = useState(null)
  const [cargando, setCargando] = useState(Boolean(supabase))

  useEffect(() => {
    if (!supabase) return
    supabase.auth.getSession().then(({ data }) => {
      setSesion(data.session)
      setCargando(false)
    })
    const { data } = supabase.auth.onAuthStateChange((_evento, s) => setSesion(s))
    return () => data.subscription.unsubscribe()
  }, [])

  const valor = {
    sesion,
    usuario: sesion?.user ?? null,
    cargando,
    iniciarSesion: (email, password) => supabase.auth.signInWithPassword({ email, password }),
    registrarse: (email, password, nombre) =>
      supabase.auth.signUp({ email, password, options: { data: { nombre } } }),
    cerrarSesion: () => supabase.auth.signOut(),
  }
  return <AuthContext.Provider value={valor}>{children}</AuthContext.Provider>
}

// eslint-disable-next-line react-refresh/only-export-components
export const useAuth = () => useContext(AuthContext)
