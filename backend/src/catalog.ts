import { fetchWithTimeout } from './auth.js'
import { tmdbApiUrl, tmdbToken } from './config.js'
import { HttpError, isPosterPath } from './validation.js'

// Поиск фильмов в открытой кинобазе TMDB.
// Туда уходит только название: ни пользователя, ни его записей TMDB не видит.

type Kind = 'movie' | 'series'

// Вариант из поиска.
export type CatalogItem = {
    id: number
    kind: Kind
    title: string
    originalTitle: string
    year: number | null
    poster: string | null
}

// Данные для заполнения формы.
export type CatalogDetails = CatalogItem & {
    genre: string | null
    description: string
    runtime: number | null
    // Сколько серий в каждом сезоне: ключ — номер сезона.
    seasons: Record<string, number>
}

type TmdbItem = {
    id: number
    media_type?: string
    title?: string
    name?: string
    original_title?: string
    original_name?: string
    release_date?: string
    first_air_date?: string
    poster_path?: string | null
}
type TmdbDetails = TmdbItem & {
    overview?: string
    genres?: { id: number }[]
    runtime?: number | null
    episode_run_time?: number[]
    seasons?: { season_number: number; episode_count: number }[]
}

// Жанр TMDB → id жанра в нашей таблице genres.
const genres: Record<number, string> = {
    16: 'animation', 28: 'action', 12: 'adventure', 35: 'comedy', 80: 'crime',
    99: 'documentary', 18: 'drama', 10751: 'family', 14: 'fantasy', 36: 'history',
    27: 'horror', 9648: 'detective', 10749: 'romance', 878: 'sci-fi',
    53: 'thriller', 10752: 'war', 10759: 'action', 10762: 'family',
    10765: 'sci-fi', 10768: 'war',
}

async function request<T>(path: string, params: Record<string, string> = {}): Promise<T> {
    if (!tmdbToken) {
        throw new HttpError(503, 'CATALOG_DISABLED', 'Кинобаза не подключена')
    }
    const query = new URLSearchParams({ language: 'ru-RU', ...params })
    let response: Response
    try {
        response = await fetchWithTimeout(`${tmdbApiUrl}${path}?${query}`, {
            headers: { Authorization: `Bearer ${tmdbToken}`, Accept: 'application/json' },
            signal: AbortSignal.timeout(6000),
        })
    } catch {
        throw new HttpError(503, 'CATALOG_UNAVAILABLE', 'Кинобаза не отвечает. Попробуйте позже')
    }
    if (response.status === 404) throw new HttpError(404, 'NOT_FOUND', 'Такого фильма нет в кинобазе')
    if (!response.ok) {
        // Ключ в журнал не пишем, только код ответа.
        console.error(`TMDB: код ${response.status}`)
        throw new HttpError(503, 'CATALOG_UNAVAILABLE', 'Кинобаза не отвечает. Попробуйте позже')
    }
    return await response.json() as T
}

function toItem(item: TmdbItem, kind: Kind): CatalogItem {
    const date = (kind === 'movie' ? item.release_date : item.first_air_date) ?? ''
    return {
        id: item.id,
        kind,
        title: (kind === 'movie' ? item.title : item.name) ?? '',
        originalTitle: (kind === 'movie' ? item.original_title : item.original_name) ?? '',
        year: /^\d{4}/.test(date) ? Number(date.slice(0, 4)) : null,
        poster: isPosterPath(item.poster_path) ? item.poster_path : null,
    }
}

export async function searchCatalog(query: string): Promise<CatalogItem[]> {
    const { results } = await request<{ results: TmdbItem[] }>('/search/multi', { query })
    return results
        .filter((item) => item.media_type === 'movie' || item.media_type === 'tv')
        .map((item) => toItem(item, item.media_type === 'movie' ? 'movie' : 'series'))
        .filter((item) => item.title !== '')
        .slice(0, 6)
}

// Описание до 500 символов, по возможности целыми предложениями.
export function shorten(text: string, limit = 500): string {
    const value = text.trim()
    if (value.length <= limit) return value
    const cut = value.slice(0, limit - 1)
    const sentence = Math.max(cut.lastIndexOf('. '), cut.lastIndexOf('! '), cut.lastIndexOf('? '))
    return sentence > limit / 2 ? cut.slice(0, sentence + 1) : `${cut.slice(0, cut.lastIndexOf(' '))}…`
}

export async function getCatalogDetails(kind: Kind, id: number): Promise<CatalogDetails> {
    const item = await request<TmdbDetails>(`/${kind === 'movie' ? 'movie' : 'tv'}/${id}`)
    const ids = (item.genres ?? []).map((genre) => genre.id)
    // Мультфильм остаётся мультфильмом, даже если в списке он не первый.
    const genreId = ids.includes(16) ? 16 : ids.find((genre) => genres[genre])
    const runtime = kind === 'movie' ? item.runtime : item.episode_run_time?.[0]
    return {
        ...toItem(item, kind),
        genre: genreId ? genres[genreId] : null,
        description: shorten(item.overview ?? ''),
        runtime: runtime && runtime <= 1000 ? runtime : null,
        // Сезон 0 — это спецвыпуски, их не считаем.
        seasons: Object.fromEntries((item.seasons ?? [])
            .filter((season) => season.season_number > 0 && season.episode_count > 0)
            .map((season) => [season.season_number, season.episode_count])),
    }
}

function normalize(text: string): string {
    return text.toLowerCase().replaceAll('ё', 'е').replace(/[^\p{L}\p{N}]+/gu, ' ').trim()
}

// Выбирает тот самый фильм. Лучше не найти ничего, чем поставить чужой постер.
export function pickMatch(items: CatalogItem[], title: string, year: number): CatalogItem | null {
    const wanted = normalize(title)
    const matches = items.filter((item) => item.year !== null &&
        Math.abs(item.year - year) <= 1 &&
        (normalize(item.title) === wanted || normalize(item.originalTitle) === wanted))
    return matches.find((item) => item.year === year) ?? matches[0] ?? null
}

export async function findPoster(title: string, year: number, kind: Kind): Promise<string | null> {
    const { results } = await request<{ results: TmdbItem[] }>(
        kind === 'movie' ? '/search/movie' : '/search/tv', { query: title })
    const withPoster = results.map((item) => toItem(item, kind)).filter((item) => item.poster)
    return pickMatch(withPoster, title, year)?.poster ?? null
}

type TmdbVideo = { key: string; site: string; type: string; iso_639_1?: string | null; official?: boolean }

export type Trailer = { key: string; russian: boolean }

// Сначала трейлер на русском, потом любой трейлер, потом короткий тизер.
export function pickTrailer(videos: TmdbVideo[]): Trailer | null {
    const score = (video: TmdbVideo) =>
        (video.type === 'Trailer' ? 4 : 0) + (video.iso_639_1 === 'ru' ? 2 : 0) + (video.official ? 1 : 0)
    const best = videos
        .filter((video) => video.site === 'YouTube' && ['Trailer', 'Teaser'].includes(video.type) &&
            /^[A-Za-z0-9_-]{6,20}$/.test(video.key))
        .sort((a, b) => score(b) - score(a))[0]
    return best ? { key: best.key, russian: best.iso_639_1 === 'ru' } : null
}

export async function findTrailer(
    title: string, year: number, kind: Kind, poster: string | null,
): Promise<Trailer | null> {
    const type = kind === 'movie' ? 'movie' : 'tv'
    const { results } = await request<{ results: TmdbItem[] }>(`/search/${type}`, { query: title })
    const items = results.map((item) => toItem(item, kind))
    // Тот же постер — точно тот же фильм. Иначе сверяем название и год.
    const match = items.find((item) => poster && item.poster === poster) ?? pickMatch(items, title, year)
    if (!match) return null
    const videos = await request<{ results: TmdbVideo[] }>(`/${type}/${match.id}/videos`,
        { include_video_language: 'ru,en,null' })
    return pickTrailer(videos.results)
}
