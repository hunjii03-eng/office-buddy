// Keeps the page usable with no connection, which is when the game matters
const CACHE = 'office-buddy-1'
const FILES = ['./', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png', 'icon-mask.png']

self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(FILES)).then(() => self.skipWaiting()))
})
self.addEventListener('activate', event => {
  // Other projects of the same owner share this origin, so only this app's caches are removed
  event.waitUntil(caches.keys()
    .then(names => Promise.all(names.filter(name => name.startsWith('office-buddy-') && name !== CACHE).map(name => caches.delete(name))))
    .then(() => self.clients.claim()))
})
const answer = async request => {
  const cache = await caches.open(CACHE)
  const isPage = request.mode === 'navigate'
  const key = isPage ? './' : request
  try {
    const response = await fetch(request)
    if (response.ok && (isPage || await cache.match(request))) await cache.put(key, response.clone())

    return response
  } catch (error) {
    const kept = await cache.match(key)
    if (kept) return kept
    throw error
  }
}
self.addEventListener('fetch', event => {
  const url = new URL(event.request.url)
  const root = new URL('./', self.location).pathname
  if (event.request.method !== 'GET' || url.origin !== self.location.origin) return
  // Only the app page itself falls back to the app page
  if (event.request.mode === 'navigate' && url.pathname !== root && url.pathname !== `${root}index.html`) return
  event.respondWith(answer(event.request))
})
