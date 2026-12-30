// Что делать со ссылкой «Где смотреть»:
// frame — официальный плеер сервиса, file — прямая ссылка на видеофайл,
// site — обычный сайт: его можно только открыть в новой вкладке.
export type WatchSource =
    | { type: 'frame'; service: string; src: string }
    | { type: 'file'; src: string }
    | { type: 'site'; host: string; src: string }

export const playableServices = 'YouTube, RUTUBE, VK Видео, OK, Vimeo и Dailymotion'

// Пусто — null, негодная ссылка — undefined. http:// заменяем на https://.
// Из кода вставки (<iframe src="…">) берём только адрес.
export function normalizeUrl(text: string): string | null | undefined {
    const fromCode = text.match(/<iframe[^>]*\ssrc=["']([^"']+)["']/i)?.[1]
    const value = (fromCode ?? text).trim().replace(/^\/\//, 'https://').replace(/^https?:\/\//i, 'https://')
    if (value === '') return null
    const valid = value.length <= 1000 && /^https:\/\/[^\s/]+\.\S+$/.test(value) && URL.canParse(value)
    return valid ? value : undefined
}

// Адрес плеера собираем сами из номера видео. Чужие адреса в окно плеера не попадают,
// а CSP (frame-src) дополнительно разрешает только эти сервисы.
export function getWatchSource(link: string | null, minute: number | null = null): WatchSource | null {
    if (!link || !URL.canParse(link)) return null
    const url = new URL(link)
    if (url.protocol !== 'https:' || url.port !== '' || url.username !== '') return null
    const host = url.hostname.replace(/^(www|m)\./, '')
    const path = url.pathname
    const frame = (service: string, src: string): WatchSource => ({ type: 'frame', service, src })

    if (['youtu.be', 'youtube.com', 'youtube-nocookie.com'].includes(host)) {
        const id = host === 'youtu.be'
            ? path.slice(1)
            : url.searchParams.get('v') ?? path.match(/^\/(?:embed|live|shorts)\/([^/]+)/)?.[1]
        if (id && /^[A-Za-z0-9_-]{11}$/.test(id)) {
            const start = minute ? `&start=${minute * 60}` : ''
            return frame('YouTube', `https://www.youtube-nocookie.com/embed/${id}?autoplay=1&rel=0&hl=ru${start}`)
        }
    }
    if (host === 'rutube.ru') {
        const id = path.match(/^\/(?:video(?:\/private)?|shorts|play\/embed)\/([0-9a-f]{32})(?:\/|$)/)?.[1]
        if (id) {
            // У видео «по ссылке» есть ключ p, без него оно не откроется.
            const key = url.searchParams.get('p')
            return frame('RUTUBE', `https://rutube.ru/play/embed/${id}/?${new URLSearchParams({ ...(key && { p: key }), autoplay: 'true' })}`)
        }
    }
    if (['vkvideo.ru', 'vk.com', 'vk.ru'].includes(host)) {
        const place = path === '/video_ext.php'
            ? `video${url.searchParams.get('oid')}_${url.searchParams.get('id')}`
            : `${path} ${url.searchParams.get('z') ?? ''}`
        const [, oid, id] = place.match(/video(-?\d+)_(\d+)/) ?? []
        if (oid && id) {
            const hash = url.searchParams.get('hash')
            return frame('VK Видео', `https://vkvideo.ru/video_ext.php?${new URLSearchParams({ oid, id, ...(hash && { hash }), hd: '3', autoplay: '1' })}`)
        }
    }
    if (host === 'ok.ru') {
        const id = path.match(/^\/(?:video|videoembed)\/(\d+)/)?.[1]
        if (id) return frame('OK', `https://ok.ru/videoembed/${id}?autoplay=1`)
    }
    if (host === 'vimeo.com' || host === 'player.vimeo.com') {
        const [, id, key] = path.match(/^\/(?:video\/)?(\d+)(?:\/([0-9a-f]+))?/) ?? []
        const hash = key ?? url.searchParams.get('h')
        if (id) return frame('Vimeo', `https://player.vimeo.com/video/${id}?${new URLSearchParams({ ...(hash && { h: hash }), autoplay: '1' })}`)
    }
    if (host === 'dailymotion.com' || host === 'dai.ly') {
        const id = path.match(host === 'dai.ly' ? /^\/([a-z0-9]+)/i : /^\/(?:embed\/)?video\/([a-z0-9]+)/i)?.[1]
        if (id) return frame('Dailymotion', `https://www.dailymotion.com/embed/video/${id}?autoplay=1`)
    }
    if (/\.(mp4|m4v|webm|ogv|mov|m3u8)$/i.test(path)) return { type: 'file', src: link }
    return { type: 'site', host, src: link }
}
