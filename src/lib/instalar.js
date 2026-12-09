import { useEffect, useState } from 'react'

/*
 * Chrome lanza "beforeinstallprompt" cuando la PWA es instalable.
 * Se captura a nivel de módulo porque puede llegar antes de que React monte.
 */
let eventoPendiente = null
const suscriptores = new Set()
const avisar = () => suscriptores.forEach((fn) => fn(eventoPendiente))

if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault() // usamos nuestro propio botón en lugar del mini-banner
    eventoPendiente = e
    avisar()
  })
  window.addEventListener('appinstalled', () => {
    eventoPendiente = null
    avisar()
  })
}

export const esAppInstalada = () =>
  typeof window !== 'undefined' &&
  (window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true)

/** Devuelve una función para instalar, o null si no se puede (ya instalada o navegador sin soporte). */
export function useInstalarApp() {
  const [evento, setEvento] = useState(eventoPendiente)

  useEffect(() => {
    suscriptores.add(setEvento)
    return () => suscriptores.delete(setEvento)
  }, [])

  if (!evento || esAppInstalada()) return null
  return async () => {
    evento.prompt()
    await evento.userChoice
    eventoPendiente = null
    avisar()
  }
}
