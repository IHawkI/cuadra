/* Service worker de Cuadra
 * - HTML: primero red (para recibir versiones nuevas), si no hay conexión usa la copia guardada.
 * - /assets/* (nombres con hash, nunca cambian): primero caché.
 * - Resto de archivos propios: devuelve caché y actualiza en segundo plano.
 * - Peticiones a Supabase u otros dominios: no se tocan (siempre en vivo).
 */
const VERSION = 'cuadra-v1'
const SHELL = `${VERSION}-shell`
const ASSETS = `${VERSION}-assets`

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(SHELL)
      const res = await fetch('./', { cache: 'no-store' })
      await cache.put('./', res.clone())
      // Precarga el JS/CSS inicial para que la app abra sin conexión desde la primera visita
      const html = await res.text()
      const urls = [...html.matchAll(/(?:src|href)="(\.?\/?assets\/[^"]+)"/g)].map((m) => m[1])
      const assets = await caches.open(ASSETS)
      await assets.addAll([...new Set(urls)])
      await cache.addAll(['./manifest.webmanifest', './icons/icon-192.png', './favicon.svg'])
      await self.skipWaiting()
    })(),
  )
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const nombres = await caches.keys()
      await Promise.all(nombres.filter((n) => !n.startsWith(VERSION)).map((n) => caches.delete(n)))
      await self.clients.claim()
    })(),
  )
})

self.addEventListener('fetch', (event) => {
  const { request } = event
  if (request.method !== 'GET') return
  const url = new URL(request.url)
  if (url.origin !== self.location.origin) return

  if (request.mode === 'navigate') {
    event.respondWith(
      (async () => {
        try {
          const res = await fetch(request)
          const cache = await caches.open(SHELL)
          cache.put('./', res.clone())
          return res
        } catch {
          return (await caches.match('./')) ?? Response.error()
        }
      })(),
    )
    return
  }

  if (url.pathname.includes('/assets/')) {
    event.respondWith(
      (async () => {
        const guardado = await caches.match(request)
        if (guardado) return guardado
        const res = await fetch(request)
        if (res.ok) (await caches.open(ASSETS)).put(request, res.clone())
        return res
      })(),
    )
    return
  }

  event.respondWith(
    (async () => {
      const cache = await caches.open(SHELL)
      const guardado = await cache.match(request)
      const red = fetch(request)
        .then((res) => {
          if (res.ok) cache.put(request, res.clone())
          return res
        })
        .catch(() => guardado ?? Response.error())
      return guardado ?? red
    })(),
  )
})
