import { useSyncExternalStore } from 'react'

// Плееры, которые сервисы сами разрешают вставлять на другие сайты и которые сообщают текущую секунду.
// Остальные сайты открываются в новой вкладке.
export type Player = {
    service: string
    src: string
    origin: string
    // Сообщение, после которого плеер начинает присылать время.
    hello?: unknown
}
export type PlayerState = { time: number; duration: number; paused: boolean; ended: boolean }

// Адрес плеера собираем сами из номера видео: чужой адрес в окно не попадёт.
// Дополнительно CSP (frame-src) разрешает только эти три сервиса.
export function getPlayer(link: string | null, seconds = 0): Player | null {
    if (!link || !URL.canParse(link)) return null
    const url = new URL(link)
    if (url.protocol !== 'https:' || url.port !== '' || url.username !== '') return null
    const host = url.hostname.replace(/^(www|m)\./, '')
    const path = url.pathname
    const start = Math.max(0, Math.floor(seconds))

    if (['youtu.be', 'youtube.com', 'youtube-nocookie.com'].includes(host)) {
        const id = host === 'youtu.be'
            ? path.slice(1)
            : url.searchParams.get('v') ?? path.match(/^\/(?:embed|live|shorts)\/([^/]+)/)?.[1]
        if (!id || !/^[A-Za-z0-9_-]{11}$/.test(id)) return null
        const query = new URLSearchParams({ autoplay: '1', rel: '0', hl: 'ru', enablejsapi: '1', ...(start && { start: String(start) }) })
        return {
            service: 'YouTube', origin: 'https://www.youtube-nocookie.com',
            src: `https://www.youtube-nocookie.com/embed/${id}?${query}`,
            hello: JSON.stringify({ event: 'listening', id: 1 }),
        }
    }
    if (host === 'rutube.ru') {
        const id = path.match(/^\/(?:video(?:\/private)?|shorts|play\/embed)\/([0-9a-f]{32})(?:\/|$)/)?.[1]
        if (!id) return null
        // У видео «по ссылке» есть ключ p, без него оно не откроется.
        const key = url.searchParams.get('p')
        const query = new URLSearchParams({ ...(key && { p: key }), ...(start && { t: String(start) }), autoplay: 'true' })
        return { service: 'RUTUBE', origin: 'https://rutube.ru', src: `https://rutube.ru/play/embed/${id}/?${query}` }
    }
    if (['vkvideo.ru', 'vk.com', 'vk.ru'].includes(host)) {
        const place = path === '/video_ext.php'
            ? `video${url.searchParams.get('oid')}_${url.searchParams.get('id')}`
            : `${path} ${url.searchParams.get('z') ?? ''}`
        const [, oid, id] = place.match(/video(-?\d+)_(\d+)/) ?? []
        if (!oid || !id) return null
        const hash = url.searchParams.get('hash')
        const query = new URLSearchParams({
            oid, id, ...(hash && { hash }), hd: '3', autoplay: '1', js_api: '1', ...(start && { t: `${start}s` }),
        })
        return {
            service: 'VK Видео', origin: 'https://vkvideo.ru',
            src: `https://vkvideo.ru/video_ext.php?${query}`, hello: { method: 'init' },
        }
    }
    if (host === 'fixtyflux.cfd') {
        if (path !== '/watch') return null
        const id = url.searchParams.get('id')
        if (!id || !/^\d+$/.test(id)) return null

        const query = new URLSearchParams({ id, autoplay: '1' })
        return {
            service: 'fixtyflux',
            origin: 'https://fixtyflux.cfd',
            src: 'https://fixtyflux.cfd' + path + '?' + query.toString(),
        }
    }





    return null
}

// Сообщение плеера → где сейчас фильм. prev нужен, потому что сервисы присылают только то, что изменилось.
export function readPlayerMessage(data: unknown, prev: PlayerState): PlayerState | null {
    let message: unknown = data
    if (typeof data === 'string') {
        try { message = JSON.parse(data) } catch { return null }
    }
    if (!message || typeof message !== 'object') return null
    const { event, type, info, data: body, time, duration, state } = message as Record<string, unknown>
    const number = (value: unknown, old: number) =>
        typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : old

    // YouTube: playerState 0 — конец, 2 — пауза.
    if (event === 'infoDelivery' && info && typeof info === 'object') {
        const { currentTime, duration: total, playerState } = info as Record<string, unknown>
        return {
            time: number(currentTime, prev.time),
            duration: number(total, prev.duration),
            paused: typeof playerState === 'number' ? playerState === 2 : prev.paused,
            ended: typeof playerState === 'number' ? playerState === 0 : prev.ended,
        }
    }
    // RUTUBE
    if (typeof type === 'string' && type.startsWith('player:')) {
        const fields = (body && typeof body === 'object' ? body : {}) as Record<string, unknown>
        if (type === 'player:currentTime') {
            return { ...prev, time: number(fields.time, prev.time), duration: number(fields.duration, prev.duration) }
        }
        if (type === 'player:changeState') {
            return { ...prev, paused: fields.state === 'pause' || fields.state === 'paused', ended: fields.state === 'completed' }
        }
        return null
    }
    // VK Видео. До запуска он сообщает время 0 — это не перемотка в начало.
    if (typeof event === 'string' && typeof state === 'string') {
        if (state === 'uninited' || state === 'unstarted') return null
        return {
            time: number(time, prev.time), duration: number(duration, prev.duration),
            paused: event === 'paused' || (event !== 'resumed' && state === 'paused'),
            ended: event === 'ended' || state === 'ended',
        }
    }
    return null
}

// Какой фильм открыт в окошке. Окно одно на весь сайт, поэтому не закрывается,
// когда запись на главной переезжает из планов в «Продолжить просмотр».
export type OpenPlayer = { mediaId: string; url: string }
const listeners = new Set<() => void>()
let opened: OpenPlayer | null = null

export function openPlayer(next: OpenPlayer | null): void {
    opened = next
    listeners.forEach((listener) => listener())
}

function subscribe(listener: () => void) {
    listeners.add(listener)
    return () => { listeners.delete(listener) }
}

export function useOpenPlayer(): OpenPlayer | null {
    return useSyncExternalStore(subscribe, () => opened)
}
