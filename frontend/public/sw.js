// Минимальный Service Worker для PWA: кэширует только статику приложения.
// Личные ответы API и Supabase никогда не сохраняются в Cache Storage.
const CACHE = 'kinovecher-static-v7'
const SHELL = ['/', '/index.html', '/manifest.webmanifest', '/icon.svg', '/icon-192.png']

self.addEventListener('install', (event) => {
    event.waitUntil(
        caches.open(CACHE).then((cache) => cache.addAll(SHELL)).then(() => self.skipWaiting()),
    )
})

self.addEventListener('activate', (event) => {
    event.waitUntil(
        caches.keys()
            .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
            .then(() => self.clients.claim()),
    )
})

self.addEventListener('fetch', (event) => {
    const { request } = event
    if (request.method !== 'GET') return

    const url = new URL(request.url)
    if (url.origin !== self.location.origin) return
    if (url.pathname.startsWith('/api/')) return

    // Навигация по SPA: сначала сеть, при оффлайне — сохранённый index.html.
    if (request.mode === 'navigate') {
        event.respondWith(
            fetch(request)
                .then((response) => {
                    if (response.ok) {
                        const copy = response.clone()
                        void caches.open(CACHE).then((cache) => cache.put('/index.html', copy))
                    }
                    return response
                })
                .catch(() => caches.match('/index.html').then((cached) => cached ?? Response.error())),
        )
        return
    }

    // Статические ресурсы (/assets/*, иконки, шрифты): из кэша с обновлением.
    if (url.pathname.startsWith('/assets/') || url.pathname.startsWith('/icon') || url.pathname === '/manifest.webmanifest') {
        event.respondWith(
            caches.match(request).then((cached) => {
                const network = fetch(request).then((response) => {
                    // Вместо пропавшего файла Render отдаёт index.html — такое не сохраняем.
                    const html = (response.headers.get('content-type') ?? '').includes('text/html')
                    if (response.ok && !html) {
                        const copy = response.clone()
                        void caches.open(CACHE).then((cache) => cache.put(request, copy))
                    }
                    return response
                }).catch(() => cached ?? Response.error())
                return cached ?? network
            }),
        )
    }
})
