// Cache only the account-independent UI. Authentication and API responses stay network-only.
const store = 'aquaria-hatchery-v1'
const path = '/hatchery/recepcion'
const shell = path + '?shell=1'

async function prepare() {
  const response = await fetch(shell, { cache: 'no-store', redirect: 'error' })
  if (!response.ok || response.headers.get('X-Aquaria-Shell') !== '1') throw Error('No se pudo preparar el tablero')
  const cache = await caches.open(store)
  await cache.put(shell, response)
}

self.addEventListener('install', event => {
  event.waitUntil(prepare().then(() => self.skipWaiting()))
})
self.addEventListener('activate', event => event.waitUntil(self.clients.claim()))
self.addEventListener('message', event => {
  if (event.data === 'refresh-board') event.waitUntil(prepare().catch(() => {}))
})

self.addEventListener('fetch', event => {
  const request = event.request
  const url = new URL(request.url)
  // Run the offline check only for a tab explicitly opened in diagnostic mode.
  if (url.origin === self.location.origin && url.searchParams.get('prueba') === 'sin-red') {
    if (url.pathname === path && request.mode === 'navigate') {
      event.respondWith(caches.match(shell, {cacheName: store}).then(r => r || Response.error()))
      return
    }
    if (url.pathname === '/api/hatchery/recepcion') {
      event.respondWith(Response.error())
      return
    }
  }
  if (request.method !== 'GET' || request.mode !== 'navigate' || url.origin !== self.location.origin ||
      ![path, '/', '/dashboard'].includes(url.pathname)) return
  event.respondWith((async () => {
    try {
      const response = await fetch(request, { signal: AbortSignal.timeout(9000) })
      if (response.status < 500) return response
      return (await caches.match(shell, { cacheName: store })) || response
    } catch {
      return (await caches.match(shell, { cacheName: store })) || Response.error()
    }
  })())
})

// A background retry can only submit the original revision under the same logged-in account.
self.addEventListener('sync', event => {
  if (!event.tag.startsWith('aq-retry-')) return
  event.waitUntil((async () => {
    const account = event.tag.slice(9)
    if (!/^[a-f0-9]{64}$/.test(account)) return
    const cache = await caches.open('aquaria-pending')
    const entry = '/offline-pending/' + account
    const saved = await cache.match(entry)
    if (!saved) return
    const payload = await saved.json()
    const response = await fetch('/api/hatchery/recepcion', {
      method: 'PUT', redirect: 'error', cache: 'no-store',
      headers: { 'Content-Type': 'application/json', 'X-Aquaria-Account': account },
      body: JSON.stringify(payload)
    })
    if (response.status >= 500) throw Error('Reintentar más tarde')
    if (response.ok) {
      const latest = await cache.match(entry)
      if (latest && (await latest.json()).revision === payload.revision) await cache.delete(entry)
    }
  })())
})
