import { fetchWithTimeout } from './auth.js'
import { cached } from './cache.js'
import { tmdbApiUrl, tmdbToken } from './config.js'
import { findKinopoiskId } from './kinopoisk.js'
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
    tmdbRating?: number | null
}

// Данные для заполнения формы.
export type CatalogDetails = CatalogItem & {
    genre: string | null
    genres: string[]
    description: string
    runtime: number | null
    tmdbRating: number | null
    director: string
    cast: string
    // Сколько серий в каждом сезоне: ключ — номер сезона.
    seasons: Record<string, number>
    // Номер на Кинопоиске. null — не нашёлся.
    kinopoiskId: string | null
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
    vote_average?: number
    vote_count?: number
}
type TmdbCredits = {
    crew?: { job?: string; name?: string }[]
    cast?: { name?: string }[]
}
type TmdbDetails = TmdbItem & {
    overview?: string
    genres?: { id: number }[]
    runtime?: number | null
    episode_run_time?: number[]
    seasons?: { season_number: number; episode_count: number }[]
    created_by?: { name?: string }[]
    credits?: TmdbCredits
}

// Жанр TMDB → id жанра в нашей таблице genres.
const genres: Record<number, string> = {
    16: 'animation', 28: 'action', 12: 'adventure', 35: 'comedy', 80: 'crime',
    99: 'documentary', 18: 'drama', 10751: 'family', 14: 'fantasy', 36: 'history',
    27: 'horror', 9648: 'detective', 10749: 'romance', 878: 'sci-fi',
    53: 'thriller', 10752: 'war', 10759: 'action', 10762: 'family',
    10765: 'sci-fi', 10768: 'war',
}

const searchTtlMs = 15 * 60 * 1000
const detailsTtlMs = 30 * 60 * 1000
const releasesTtlMs = 3 * 60 * 60 * 1000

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

function roundRating(item: TmdbItem): number | null {
    if (typeof item.vote_average !== 'number' || !Number.isFinite(item.vote_average)) return null
    if ((item.vote_count ?? 0) <= 0 || item.vote_average <= 0) return null
    return Math.round(item.vote_average * 10) / 10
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
        tmdbRating: roundRating(item),
    }
}

// TMDB отдаёт по 20 вариантов на страницу. Берём до пяти страниц — это до 100 вариантов.
const maxSearchPages = 5

export async function searchCatalog(query: string): Promise<CatalogItem[]> {
    return cached(`search:${query.toLowerCase()}`, searchTtlMs, async () => {
        type Page = { results: TmdbItem[]; total_pages?: number }
        const load = (page: number) => request<Page>('/search/multi', { query, page: String(page) })
        const first = await load(1)
        const pages = Math.min(first.total_pages ?? 1, maxSearchPages)
        const rest = await Promise.all(Array.from({ length: Math.max(0, pages - 1) }, (_, index) =>
            // Если одна из следующих страниц не пришла, показываем остальные.
            load(index + 2).catch(() => ({ results: [] }))))
        const found = [first, ...rest].flatMap((page) => page.results)
            .filter((item) => item.media_type === 'movie' || item.media_type === 'tv')
            .map((item) => toItem(item, item.media_type === 'movie' ? 'movie' : 'series'))
            .filter((item) => item.title !== '')
        // Один фильм может попасть на две страницы.
        return [...new Map(found.map((item) => [`${item.kind}${item.id}`, item])).values()]
    })
}

// Наши жанры → жанры TMDB. У сериалов часть жанров объединена, а ужасов и мелодрам в списке нет.
const discoverGenres: Record<Kind, Record<string, string>> = {
    movie: {
        animation: '16', action: '28', adventure: '12', comedy: '35', crime: '80', documentary: '99',
        drama: '18', family: '10751', fantasy: '14', history: '36', horror: '27', detective: '9648',
        romance: '10749', 'sci-fi': '878', thriller: '53', war: '10752',
    },
    series: {
        animation: '16', action: '10759', adventure: '10759', comedy: '35', crime: '80', documentary: '99',
        drama: '18', family: '10751|10762', fantasy: '10765', detective: '9648', 'sci-fi': '10765', war: '10768',
    },
}

export type RandomItem = CatalogItem & { genres: string[]; description: string }
export type RandomFilter = { kind: Kind | null; genre: string | null; minutes: number | null }

function shuffle<T>(items: T[]): T[] {
    const copy = [...items]
    for (let i = copy.length - 1; i > 0; i -= 1) {
        const j = Math.floor(Math.random() * (i + 1))
            ;[copy[i], copy[j]] = [copy[j], copy[i]]
    }
    return copy
}

// Случайные фильмы и сериалы из всей кинобазы: уже вышли, с оценкой от 6 и достаточным числом голосов.
export async function pickRandomItems({ kind, genre, minutes }: RandomFilter): Promise<RandomItem[]> {
    const kinds: Kind[] = kind ? [kind] : shuffle<Kind>(['movie', 'series'])
    for (const current of kinds) {
        const genreId = genre ? discoverGenres[current][genre] : undefined
        if (genre && !genreId) continue
        const params: Record<string, string> = {
            include_adult: 'false',
            sort_by: 'popularity.desc',
            'vote_average.gte': '6',
            'vote_count.gte': current === 'movie' ? '300' : '100',
            [current === 'movie' ? 'primary_release_date.lte' : 'first_air_date.lte']: new Date().toISOString().slice(0, 10),
            ...(genreId && { with_genres: genreId }),
            ...(minutes && { 'with_runtime.gte': '1', 'with_runtime.lte': String(minutes) }),
        }
        type Page = { results: (TmdbItem & { genre_ids?: number[]; overview?: string })[]; total_pages?: number }
        const load = (page: number) => cached(`discover:${current}:${genre}:${minutes}:${page}`, releasesTtlMs,
            () => request<Page>(`/discover/${current === 'movie' ? 'movie' : 'tv'}`, { ...params, page: String(page) }))
        const first = await load(1)
        // TMDB отдаёт не больше 500 страниц.
        const page = 1 + Math.floor(Math.random() * Math.min(first.total_pages ?? 1, 500))
        const { results } = page > 1 ? await load(page) : first
        const found = results
            .map((item) => ({
                ...toItem(item, current),
                genres: [...new Set((item.genre_ids ?? []).map((id) => genres[id]).filter(Boolean))],
                description: shorten(item.overview ?? '', 300),
            }))
            .filter((item) => item.title !== '')
        if (found.length > 0) return shuffle(found)
    }
    return []
}

// Описание до 500 символов, по возможности целыми предложениями.
export function shorten(text: string, limit = 500): string {
    const value = text.trim()
    if (value.length <= limit) return value
    const cut = value.slice(0, limit - 1)
    const sentence = Math.max(cut.lastIndexOf('. '), cut.lastIndexOf('! '), cut.lastIndexOf('? '))
    return sentence > limit / 2 ? cut.slice(0, sentence + 1) : `${cut.slice(0, cut.lastIndexOf(' '))}…`
}

function joinNames(names: (string | undefined)[], limit: number, maxLength: number): string {
    const unique = [...new Set(names.map((name) => name?.trim() ?? '').filter(Boolean))].slice(0, limit)
    return unique.join(', ').slice(0, maxLength)
}

export async function getCatalogDetails(kind: Kind, id: number): Promise<CatalogDetails> {
    const details = await loadDetails(kind, id)
    // Запасная ссылка откроет поиск Кинопоиска, поэтому сбой не мешает.
    const kinopoiskId = await findKinopoiskId(
        kind,
        id,
        details.title || details.originalTitle,
        details.year ?? undefined,
        details.originalTitle
    ).catch(() => null)
    return { ...details, kinopoiskId }
}


async function loadDetails(kind: Kind, id: number): Promise<Omit<CatalogDetails, 'kinopoiskId'>> {
    return cached(`details:${kind}:${id}`, detailsTtlMs, async () => {
        const item = await request<TmdbDetails>(
            `/${kind === 'movie' ? 'movie' : 'tv'}/${id}`,
            { append_to_response: 'credits' },
        )
        const ids = (item.genres ?? []).map((genre) => genre.id)
        const mapped = [...new Set(ids.map((genre) => genres[genre]).filter(Boolean))]
        // Мультфильм остаётся основным жанром, даже если в списке TMDB он не первый.
        if (mapped.includes('animation') && mapped[0] !== 'animation') {
            mapped.splice(mapped.indexOf('animation'), 1)
            mapped.unshift('animation')
        }
        const runtime = kind === 'movie' ? item.runtime : item.episode_run_time?.[0]
        const directors = kind === 'movie'
            ? (item.credits?.crew ?? []).filter((person) => person.job === 'Director').map((person) => person.name)
            : (item.created_by ?? []).map((person) => person.name)
        const cast = (item.credits?.cast ?? []).map((person) => person.name)

        return {
            ...toItem(item, kind),
            genre: mapped[0] ?? null,
            genres: mapped.slice(0, 6),
            description: shorten(item.overview ?? ''),
            runtime: runtime && runtime <= 1000 ? runtime : null,
            tmdbRating: roundRating(item),
            director: joinNames(directors, 2, 150),
            cast: joinNames(cast, 4, 300),
            // Сезон 0 — это спецвыпуски, их не считаем.
            seasons: Object.fromEntries((item.seasons ?? [])
                .filter((season) => season.season_number > 0 && season.episode_count > 0)
                .map((season) => [season.season_number, season.episode_count])),
        }
    })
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

export async function findMatch(
    title: string, year: number, kind: Kind, poster: string | null = null,
): Promise<CatalogItem | null> {
    const type = kind === 'movie' ? 'movie' : 'tv'
    const { results } = await request<{ results: TmdbItem[] }>(`/search/${type}`, { query: title })
    const items = results.map((item) => toItem(item, kind))
    return items.find((item) => poster && item.poster === poster) ?? pickMatch(items, title, year)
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
    title: string, year: number, kind: Kind, poster: string | null, tmdbId: number | null = null,
): Promise<Trailer | null> {
    const type = kind === 'movie' ? 'movie' : 'tv'
    let id = tmdbId
    if (!id) {
        const match = await findMatch(title, year, kind, poster)
        if (!match) return null
        id = match.id
    }
    return cached(`trailer:${type}:${id}`, detailsTtlMs, async () => {
        const videos = await request<{ results: TmdbVideo[] }>(`/${type}/${id}/videos`,
            { include_video_language: 'ru,en,null' })
        return pickTrailer(videos.results)
    })
}

export async function findRecommendations(
    title: string, year: number, kind: Kind, poster: string | null, tmdbId: number | null = null,
): Promise<{ items: CatalogItem[]; tmdbId: number | null }> {
    const type = kind === 'movie' ? 'movie' : 'tv'
    let id = tmdbId
    if (!id) {
        const match = await findMatch(title, year, kind, poster)
        if (!match) return { items: [], tmdbId: null }
        id = match.id
    }
    const items = await cached(`recs:${type}:${id}`, detailsTtlMs, async () => {
        let { results } = await request<{ results: TmdbItem[] }>(`/${type}/${id}/recommendations`)
        if (results.length === 0) {
            ({ results } = await request<{ results: TmdbItem[] }>(`/${type}/${id}/similar`))
        }
        return results
            .map((item) => toItem(item, kind))
            .filter((item) => item.title !== '' && item.id !== id)
            .slice(0, 8)
    })
    return { items, tmdbId: id }
}

type TmdbEpisode = { air_date?: string | null; season_number?: number; episode_number?: number }

export type EpisodeDate = { date: string; season: number; episode: number }
export type SeriesReleases = { last: EpisodeDate | null; next: EpisodeDate | null }

function toEpisode(value: TmdbEpisode | null | undefined): EpisodeDate | null {
    if (!value || typeof value.air_date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value.air_date) ||
        typeof value.season_number !== 'number' || typeof value.episode_number !== 'number') return null
    return { date: value.air_date, season: value.season_number, episode: value.episode_number }
}

// Последняя вышедшая и ближайшая серия по данным TMDB. Даты — премьеры в стране сериала.
export async function getSeriesReleases(tmdbId: number): Promise<SeriesReleases> {
    return cached(`releases:${tmdbId}`, releasesTtlMs, async () => {
        const item = await request<{
            last_episode_to_air?: TmdbEpisode | null
            next_episode_to_air?: TmdbEpisode | null
        }>(`/tv/${tmdbId}`)
        return { last: toEpisode(item.last_episode_to_air), next: toEpisode(item.next_episode_to_air) }
    })
}

export type SeasonEpisode = { episode: number; name: string; date: string | null }

export async function getSeasonEpisodes(tmdbId: number, season: number): Promise<SeasonEpisode[]> {
    return cached(`season:${tmdbId}:${season}`, releasesTtlMs, async () => {
        const { episodes } = await request<{
            episodes?: { episode_number?: number; name?: string; air_date?: string | null }[]
        }>(`/tv/${tmdbId}/season/${season}`)
        return (episodes ?? []).flatMap((item) => {
            const { episode_number: episode, name, air_date: date } = item
            if (typeof episode !== 'number' || !Number.isInteger(episode) || episode < 1 || episode > 2000) return []
            return [{
                episode,
                name: (name ?? '').slice(0, 150),
                date: date && /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : null,
            }]
        })
    })
}

export type WatchProvider = {
    id: number
    name: string
    logo: string | null
    type: 'stream' | 'rent' | 'buy'
}

export type WatchProvidersResult = {
    region: string
    link: string | null
    providers: WatchProvider[]
    tmdbId: number | null
}

type TmdbProviderEntry = { provider_id: number; provider_name: string; logo_path?: string | null }
type TmdbRegionProviders = {
    link?: string
    flatrate?: TmdbProviderEntry[]
    free?: TmdbProviderEntry[]
    rent?: TmdbProviderEntry[]
    buy?: TmdbProviderEntry[]
}

const providersTtlMs = 6 * 60 * 60 * 1000

// Легальные онлайн-кинотеатры из TMDB (данные JustWatch). Приоритет — регион RU.
export async function findWatchProviders(
    title: string, year: number, kind: Kind, poster: string | null, tmdbId: number | null = null,
): Promise<WatchProvidersResult> {
    const type = kind === 'movie' ? 'movie' : 'tv'
    let id = tmdbId
    if (!id) {
        const match = await findMatch(title, year, kind, poster)
        if (!match) return { region: 'RU', link: null, providers: [], tmdbId: null }
        id = match.id
    }
    const data = await cached(`providers:${type}:${id}`, providersTtlMs, async () => {
        const { results } = await request<{ results: Record<string, TmdbRegionProviders> }>(
            `/${type}/${id}/watch/providers`,
        )
        const region = results.RU ? 'RU' : results.US ? 'US' : Object.keys(results)[0] ?? 'RU'
        const bucket = results[region]
        if (!bucket) return { region, link: null, providers: [] as WatchProvider[] }

        const seen = new Set<number>()
        const providers: WatchProvider[] = []
        const push = (list: TmdbProviderEntry[] | undefined, offer: WatchProvider['type']) => {
            for (const entry of list ?? []) {
                if (seen.has(entry.provider_id)) continue
                seen.add(entry.provider_id)
                providers.push({
                    id: entry.provider_id,
                    name: entry.provider_name,
                    logo: isPosterPath(entry.logo_path) ? entry.logo_path : null,
                    type: offer,
                })
            }
        }
        push(bucket.free, 'stream')
        push(bucket.flatrate, 'stream')
        push(bucket.rent, 'rent')
        push(bucket.buy, 'buy')

        const safeLink = typeof bucket.link === 'string' && bucket.link.startsWith('https://')
            ? bucket.link : null
        return { region, link: safeLink, providers: providers.slice(0, 10) }
    })
    return { ...data, tmdbId: id }
}

// Находит фильм в TMDB и возвращает полные детали для дозаполнения старых записей.
export async function enrichFromCatalog(
    title: string, year: number, kind: Kind, poster: string | null, tmdbId: number | null = null,
): Promise<CatalogDetails | null> {
    let id = tmdbId
    if (!id) {
        const match = await findMatch(title, year, kind, poster)
        if (!match) return null
        id = match.id
    }
    return getCatalogDetails(kind, id).catch(() => null)
}
