import { fetchWithTimeout } from './auth.js'
import { cached } from './cache.js'
import { youtubeApiKey, youtubeApiUrl } from './config.js'

type SearchItem = { id?: { videoId?: string }; snippet?: { title?: string } }
export type FoundTrailer = { key: string; name: string }

// Google даёт около 100 поисков в день, поэтому ответ держим неделю.
const searchTtlMs = 7 * 24 * 60 * 60 * 1000

const words = (text: string) => ` ${text.toLowerCase().replaceAll('ё', 'е').replace(/&#?\w+;/g, ' ')
    .replace(/[^\p{L}\p{N}]+/gu, ' ').trim()} `

// Поиск YouTube приносит и обзоры, и трейлеры других фильмов. Оставляем только похожее на правду.
export function isRussianTrailer(videoTitle: string, title: string, year: number): boolean {
    const text = words(videoTitle)
    const wanted = words(title)
    if (!text.includes(wanted) || !/ (трейлер|тизер)/.test(text)) return false
    if (/обзор|реакци|разбор|пароди|фанат|фан трейлер|концепт|игр[аы] |геймплей/.test(text.replace(wanted, ' '))) return false
    const years = (text.replace(wanted, ' ').match(/ (19|20)\d{2}(?= )/g) ?? []).map(Number)
    // Одно слово в названии бывает у многих фильмов, там без года не обойтись.
    if (years.length === 0) return wanted.trim().includes(' ')
    return years.some((value) => Math.abs(value - year) <= 1)
}

export async function searchRussianTrailers(title: string, year: number): Promise<FoundTrailer[]> {
    if (!youtubeApiKey || !title || !year) return []
    return cached(`youtube:${year}:${words(title)}`, searchTtlMs, async () => {
        const query = new URLSearchParams({
            part: 'snippet', type: 'video', videoEmbeddable: 'true', videoDuration: 'short',
            relevanceLanguage: 'ru', safeSearch: 'moderate', maxResults: '15',
            q: `${title} ${year} трейлер на русском`,
        })
        // Ключ отправляем заголовком, чтобы он не попал в адрес и журналы.
        const response = await fetchWithTimeout(`${youtubeApiUrl}/search?${query}`, {
            headers: { 'X-Goog-Api-Key': youtubeApiKey, Accept: 'application/json' },
            signal: AbortSignal.timeout(6000),
        })
        if (!response.ok) throw new Error(`YouTube: код ${response.status}`)
        const { items } = await response.json() as { items?: SearchItem[] }
        return (items ?? [])
            .map(({ id, snippet }) => ({ key: id?.videoId ?? '', name: snippet?.title ?? '' }))
            .filter(({ name }) => isRussianTrailer(name, title, year))
    })
}
