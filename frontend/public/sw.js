// Минимальный Service Worker для PWA: кэширует только статику приложения.
// Личные ответы API и Supabase никогда не сохраняются в Cache Storage.
const CACHE = 'kinovecher-static-v9'
const ALERTS = 'kinovecher-alerts'
const SHELL = ['/', '/index.html', '/manifest.webmanifest', '/icon.svg', '/icon-192.png']

self.addEventListener('install', (event) => {
    event.waitUntil(
        caches.open(CACHE).then((cache) => cache.addAll(SHELL)).then(() => self.skipWaiting()),
    )
})

self.addEventListener('activate', (event) => {
    event.waitUntil(
        caches.keys()
            .then((keys) => Promise.all(keys.filter((k) => k !== CACHE && k !== ALERTS).map((k) => caches.delete(k))))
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

// Уведомления о новых сериях. Список дат сюда кладёт сайт (src/lib/alerts.ts).
// Каждую серию показываем один раз.
async function checkAlerts() {
    if (self.Notification?.permission !== 'granted') return
    const cache = await caches.open(ALERTS)
    const read = async (path) => {
        const saved = await cache.match(path)
        const value = saved ? await saved.json().catch(() => []) : []
        return Array.isArray(value) ? value : []
    }
    const [schedule, shown] = await Promise.all([read('/alerts/schedule'), read('/alerts/shown')])
    const now = new Date()
    const day = [now.getFullYear(), now.getMonth() + 1, now.getDate()]
        .map((part) => String(part).padStart(2, '0')).join('-')
    const ready = schedule.filter((item) => item.date <= day && !shown.includes(item.key))
    if (ready.length === 0) return
    // Сначала запоминаем: иначе две вкладки покажут одно и то же.
    await cache.put('/alerts/shown', Response.json([...shown, ...ready.map((item) => item.key)].slice(-500)))
    for (const item of ready.slice(0, 5)) {
        await self.registration.showNotification(`Новая серия: ${item.title}`, {
            body: item.text,
            icon: '/icon-192.png',
            tag: item.key,
            data: { url: item.url },
        })
    }
}

let checking = Promise.resolve()
function queueCheck() {
    checking = checking.then(checkAlerts).catch(() => undefined)
    return checking
}

self.addEventListener('message', (event) => {
    if (event.data === 'check-alerts') event.waitUntil(queueCheck())
})

self.addEventListener('periodicsync', (event) => {
    if (event.tag === 'new-episodes') event.waitUntil(queueCheck())
})

self.addEventListener('notificationclick', (event) => {
    event.notification.close()
    const target = new URL(event.notification.data?.url ?? '/', self.location.origin)
    if (target.origin !== self.location.origin) return
    event.waitUntil(self.clients.matchAll({ type: 'window' }).then((windows) => {
        const open = windows[0]
        return open
            ? open.focus().then((client) => client.navigate(target.href))
            : self.clients.openWindow(target.href)
    }))
})
