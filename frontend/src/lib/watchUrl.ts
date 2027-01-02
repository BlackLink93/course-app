// Ссылка на фильм. Пусто — null, негодная ссылка — undefined. http:// заменяем на https://.
export function normalizeUrl(text: string): string | null | undefined {
    const value = text.trim().replace(/^http:\/\//i, 'https://')
    if (value === '') return null
    return value.length <= 1000 && isSafeUrl(value) ? value : undefined
}

// Открываем только обычные https-адреса: javascript:, data: и адреса с логином не проходят.
export function isSafeUrl(link: string | null): link is string {
    if (!link || !/^https:\/\/[^\s/]+\.\S+$/i.test(link) || !URL.canParse(link)) return false
    const { protocol, username } = new URL(link)
    return protocol === 'https:' && username === ''
}

// Возвращает сохранённую ссылку или автоматически собирает её на fixtyflux по ID Кинопоиска (sourceId).
export function resolveWatchUrl(media: {
    watchUrl?: string | null
    sourceId?: string | number | null
}): string | null {
    if (media.watchUrl && isSafeUrl(media.watchUrl)) {
        return media.watchUrl
    }

    const id = media.sourceId != null ? String(media.sourceId).trim() : ''
    if (/^\d+$/.test(id)) {
        return 'https://fixtyflux.cfd' + '/watch?id=' + id
    }


    return null
}

