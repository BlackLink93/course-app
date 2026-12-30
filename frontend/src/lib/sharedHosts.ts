import { isSafeUrl } from './watchUrl'

// Ссылки на эти сервисы видят все пользователи. Тот же список проверяет база
// (supabase/migrations/202612300500_shared_watch_links.sql).
const hosts = [
    'kinopoisk.ru', 'ivi.ru', 'ivi.tv', 'okko.tv', 'wink.ru', 'kion.ru', 'start.ru', 'premier.one', 'smotrim.ru',
    'amediateka.ru', 'rutube.ru', 'vkvideo.ru', 'vk.com', 'vk.ru', 'ok.ru', 'youtube.com', 'youtu.be', 'vimeo.com',
    'dailymotion.com', 'netflix.com', 'primevideo.com', 'disneyplus.com', 'hbomax.com', 'tv.apple.com', 'mubi.com', 'kinokino.win', 'fixtyflux.cfd'
]

export function isShareableUrl(link: string | null): boolean {
    if (!isSafeUrl(link)) return false
    const { hostname, port } = new URL(link)
    return port === '' && hosts.some((host) => hostname === host || hostname.endsWith(`.${host}`))
}
