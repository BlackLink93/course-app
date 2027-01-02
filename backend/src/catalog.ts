import { fetchWithTimeout } from './auth.js'
import { cached } from './cache.js'
import { kinopoiskApiUrl, tmdbApiUrl, tmdbToken } from './config.js'
import { countryGroups, fameVotes, minImdbVotes } from './randomFilter.js'
import type { RandomFilter } from './randomFilter.js'
import { HttpError, isPosterPath } from './validation.js'
import { searchRussianTrailers } from './youtube.js'

type Kind = 'movie' | 'series'

export type CatalogItem = {
    id: number
    kind: Kind
    title: string
    originalTitle: string
    year: number | null
    poster: string | null
    tmdbRating?: number | null
}

export type CatalogDetails = CatalogItem & {
    genre: string | null
    genres: string[]
    description: string
    runtime: number | null
    tmdbRating: number | null
    director: string
    cast: string
    seasons: Record<string, number>
    kinopoiskId: string | null
}

type KpDoc = {
    id: number
    name?: string | null
    alternativeName?: string | null
    enName?: string | null
    type?: string
    isSeries?: boolean
    year?: number | null
    description?: string | null
    shortDescription?: string | null
    movieLength?: number | null
    seriesLength?: number | null
    poster?: { url?: string | null; previewUrl?: string | null } | null
    rating?: { kp?: number | null; imdb?: number | null } | null
    votes?: { kp?: number | null; imdb?: number | null } | null
    countries?: { name?: string }[]
    genres?: { name?: string }[]
    persons?: { name?: string | null; enName?: string | null; enProfession?: string }[]
    seasonsInfo?: { number?: number; episodesCount?: number }[]
    similarMovies?: KpDoc[]
    videos?: { trailers?: { url?: string | null; name?: string | null }[] | null } | null
}

const kpGenres: Record<string, string> = {
    'мультфильм': 'animation', 'аниме': 'animation',
    'боевик': 'action',
    'приключения': 'adventure',
    'комедия': 'comedy',
    'криминал': 'crime',
    'документальный': 'documentary',
    'драма': 'drama',
    'семейный': 'family', 'детский': 'family',
    'фэнтези': 'fantasy',
    'история': 'history', 'биография': 'history',
    'ужасы': 'horror',
    'детектив': 'detective',
    'мелодрама': 'romance',
    'фантастика': 'sci-fi',
    'триллер': 'thriller',
    'военный': 'war',
}

const searchTtlMs = 15 * 60 * 1000
const detailsTtlMs = 30 * 60 * 1000
const releasesTtlMs = 3 * 60 * 60 * 1000
// У API Кинопоиска есть дневной предел запросов, поэтому даты держим дольше.
const datesTtlMs = 12 * 60 * 60 * 1000

async function kpRequest<T>(path: string, params: Record<string, string | string[]> = {}): Promise<T> {
    const apiKey = process.env.KINOPOISK_API_KEY
    if (!apiKey) {
        throw new HttpError(503, 'CATALOG_DISABLED', 'Ключ Кинопоиска не настроен')
    }
    const query = new URLSearchParams()
    for (const [key, val] of Object.entries(params)) {
        if (Array.isArray(val)) {
            for (const v of val) query.append(key, v)
        } else if (val !== '') {
            query.set(key, val)
        }
    }
    const qs = query.toString()
    const url = kinopoiskApiUrl + path + (qs ? `?${qs}` : '')

    let response: Response
    try {
        response = await fetchWithTimeout(url, {
            headers: { 'X-API-KEY': apiKey, Accept: 'application/json' },
            signal: AbortSignal.timeout(8000),
        })
    } catch {
        throw new HttpError(503, 'CATALOG_UNAVAILABLE', 'Кинопоиск не отвечает. Попробуйте позже')
    }
    if (response.status === 404) throw new HttpError(404, 'NOT_FOUND', 'Фильм не найден на Кинопоиске')
    if (!response.ok) {
        console.error(`KinopoiskDev: код ${response.status}`)
        throw new HttpError(503, 'CATALOG_UNAVAILABLE', 'Кинопоиск временно недоступен')
    }
    return await response.json() as T
}

// Полная карточка фильма. Одна на подробности, похожие и трейлеры: бережём дневной предел.
function loadDoc(id: number): Promise<KpDoc> {
    return cached(`kp:doc:${id}`, detailsTtlMs, () => kpRequest<KpDoc>(`/v1.4/movie/${id}`))
}

function detectKind(doc: KpDoc): Kind {
    if (doc.isSeries === true || doc.type === 'tv-series' || doc.type === 'animated-series' || doc.type === 'mini-series') {
        return 'series'
    }
    return 'movie'
}

function roundRating(doc: KpDoc): number | null {
    const raw = doc.rating?.kp || doc.rating?.imdb
    if (typeof raw !== 'number' || !Number.isFinite(raw) || raw <= 0) return null
    return Math.round(raw * 10) / 10
}

function extractPoster(doc: KpDoc): string | null {
    // Адрес с незнакомого сервера база не примет, поэтому сразу пропускаем.
    return [doc.poster?.previewUrl, doc.poster?.url].find(isPosterPath) ?? null
}

function toItem(doc: KpDoc): CatalogItem {
    const title = (doc.name || doc.alternativeName || doc.enName || '').trim()
    const originalTitle = (doc.alternativeName || doc.enName || '').trim()
    return {
        id: doc.id,
        kind: detectKind(doc),
        title,
        originalTitle: originalTitle !== title ? originalTitle : '',
        year: typeof doc.year === 'number' && doc.year > 1880 ? doc.year : null,
        poster: extractPoster(doc),
        tmdbRating: roundRating(doc),
    }
}

export async function searchCatalog(query: string): Promise<CatalogItem[]> {
    return cached(`kp:search:${query.toLowerCase()}`, searchTtlMs, async () => {
        const data = await kpRequest<{ docs?: KpDoc[] }>('/v1.4/movie/search', {
            query,
            limit: '25',
            page: '1',
        })
        return (data.docs ?? [])
            .map(toItem)
            .filter((item) => item.id > 0 && item.title !== '')
    })
}

export type RandomItem = CatalogItem & {
    genres: string[]
    countries: string[]
    runtime: number | null
    votes: number
    description: string
}

// Концерты, шоу и трансляции на вечер кино не предлагаем.
const notCinema = ['концерт', 'церемония', 'реальное тв', 'ток-шоу', 'новости', 'игра', 'короткометражка']

// Мультфильм на десять минут — не кино на вечер, если только не просили покороче.
const minMovieMinutes = 40

const randomTtlMs = 12 * 60 * 60 * 1000
const randomPageSize = 250
// Бесплатный доступ к API отдаёт только первые 10 страниц.
const maxRandomPages = 10
const randomAnswerSize = 30

function shuffle<T>(items: T[]): T[] {
    const copy = [...items]
    for (let i = copy.length - 1; i > 0; i -= 1) {
        const j = Math.floor(Math.random() * (i + 1))
            ;[copy[i], copy[j]] = [copy[j], copy[i]]
    }
    return copy
}

function toRandomItem(doc: KpDoc): RandomItem {
    const item = toItem(doc)
    const runtime = item.kind === 'series' ? doc.seriesLength : doc.movieLength
    return {
        ...item,
        genres: mapGenres(doc.genres),
        countries: (doc.countries ?? []).map(({ name }) => name ?? '').filter(Boolean).slice(0, 3),
        runtime: runtime && runtime > 0 && runtime <= 1000 ? runtime : null,
        votes: doc.votes?.kp ?? 0,
        description: shorten(doc.description || doc.shortDescription || '', 300),
    }
}

// Случайная пачка: берём самые известные фильмы по фильтрам и перемешиваем.
// Страницы держим в памяти, чтобы не тратить дневной предел запросов.
export async function pickRandomItems(filter: RandomFilter): Promise<RandomItem[]> {
    const { kind, genre, minutes, fame, country, rating } = filter
    const [minVotes, maxVotes] = fameVotes[fame]
    const from = filter.from ?? 1900
    const to = Math.min(filter.to ?? 9999, new Date().getFullYear())
    if (from > to) return []
    const genreNames = Object.keys(kpGenres).filter((name) => kpGenres[name] === genre)
    if (genre && genreNames.length === 0) return []

    const params: Record<string, string | string[]> = {
        limit: String(randomPageSize),
        sortField: 'votes.kp',
        sortType: '-1',
        'votes.kp': `${minVotes}-${maxVotes}`,
        'rating.kp': `${rating}-10`,
        year: `${from}-${to}`,
        selectFields: ['id', 'name', 'alternativeName', 'type', 'isSeries', 'year', 'poster', 'rating', 'votes', 'genres',
            'countries', 'movieLength', 'seriesLength', 'description', 'shortDescription'],
    }
    if (kind) params.isSeries = String(kind === 'series')
    if (genreNames.length > 0) params['genres.name'] = genreNames
    if (country) params['countries.name'] = [...countryGroups[country]]
    if (minutes) params[kind === 'series' ? 'seriesLength' : 'movieLength'] = `1-${minutes}`

    const needWorldFame = (fame === 'hits' || fame === 'known') && (!country || country === 'foreign')
    const loadPage = (page: number) => cached(`kp:random:${JSON.stringify(filter)}:${page}`, randomTtlMs, async () => {
        const data = await kpRequest<{ docs?: KpDoc[]; pages?: number }>('/v1.4/movie', { ...params, page: String(page) })
        const items = (data.docs ?? [])
            .filter((doc) => {
                const votes = doc.votes?.kp ?? 0
                const tooShort = doc.movieLength && doc.movieLength < minMovieMinutes && detectKind(doc) === 'movie' &&
                    !(minutes && minutes <= 45)
                return votes >= minVotes && votes <= maxVotes && !tooShort &&
                    (!needWorldFame || (doc.votes?.imdb ?? 0) >= minImdbVotes) &&
                    !(doc.genres ?? []).some(({ name }) => notCinema.includes((name ?? '').toLowerCase()))
            })
            .map(toRandomItem)
            .filter((item) => item.title !== '')
        return { items, pages: Math.min(data.pages ?? 1, maxRandomPages) }
    })

    const first = await loadPage(1)
    const page = 1 + Math.floor(Math.random() * first.pages)
    // Не ответила дальняя страница — хватит и первой.
    const { items } = page > 1 ? await loadPage(page).catch(() => first) : first
    return shuffle(items).slice(0, randomAnswerSize)
}

function mapGenres(list?: { name?: string }[]): string[] {
    const mapped = [...new Set(
        (list ?? [])
            .map((g) => kpGenres[(g.name ?? '').toLowerCase().trim()])
            .filter(Boolean)
    )]
    if (mapped.includes('animation') && mapped[0] !== 'animation') {
        mapped.splice(mapped.indexOf('animation'), 1)
        mapped.unshift('animation')
    }
    return mapped
}

export function shorten(text: string, limit = 500): string {
    const value = text.trim()
    if (value.length <= limit) return value
    const cut = value.slice(0, limit - 1)
    const sentence = Math.max(cut.lastIndexOf('. '), cut.lastIndexOf('! '), cut.lastIndexOf('? '))
    return sentence > limit / 2 ? cut.slice(0, sentence + 1) : `${cut.slice(0, cut.lastIndexOf(' '))}…`
}

function joinNames(names: (string | null | undefined)[], limit: number, maxLength: number): string {
    const unique = [...new Set(names.map((name) => name?.trim() ?? '').filter(Boolean))].slice(0, limit)
    return unique.join(', ').slice(0, maxLength)
}

export async function getCatalogDetails(kind: Kind, id: number): Promise<CatalogDetails> {
    return cached(`kp:details:${kind}:${id}`, detailsTtlMs, async () => {
        const doc = await loadDoc(id)
        const base = toItem(doc)
        const mapped = mapGenres(doc.genres)
        const runtime = base.kind === 'movie' ? doc.movieLength : (doc.seriesLength ?? doc.movieLength)
        const persons = doc.persons ?? []
        const directors = persons
            .filter((p) => p.enProfession === 'director')
            .map((p) => p.name || p.enName)
        const cast = persons
            .filter((p) => p.enProfession === 'actor')
            .map((p) => p.name || p.enName)

        let seasons = Object.fromEntries(
            (doc.seasonsInfo ?? [])
                .filter((s) => typeof s.number === 'number' && s.number > 0 && typeof s.episodesCount === 'number' && s.episodesCount > 0)
                .map((s) => [String(s.number), s.episodesCount as number])
        )
        // Число серий приходит не всегда. Тогда считаем их по списку сезонов.
        if (base.kind === 'series' && Object.keys(seasons).length === 0) {
            const dates = await loadEpisodeDates(id).catch(() => [])
            seasons = {}
            for (const { season } of dates) seasons[season] = (seasons[season] ?? 0) + 1
        }

        return {
            ...base,
            genre: mapped[0] ?? null,
            genres: mapped.slice(0, 6),
            description: shorten(doc.description || doc.shortDescription || ''),
            runtime: runtime && runtime > 0 && runtime <= 1000 ? runtime : null,
            tmdbRating: roundRating(doc),
            director: joinNames(directors, 2, 150),
            cast: joinNames(cast, 4, 300),
            seasons,
            kinopoiskId: String(doc.id),
        }
    })
}

function normalize(text: string): string {
    return text.toLowerCase().replaceAll('ё', 'е').replace(/[^\p{L}\p{N}]+/gu, ' ').trim()
}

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
    const items = await searchCatalog(title)
    const filtered = items.filter((item) => item.kind === kind)
    return filtered.find((item) => poster && item.poster === poster) ?? pickMatch(filtered, title, year)
}

export async function findPoster(title: string, year: number, kind: Kind): Promise<string | null> {
    const match = await findMatch(title, year, kind)
    return match?.poster ?? null
}

// Трейлеры собираем из TMDB и Кинопоиска.
type TmdbVideo = { key: string; site: string; type: string; iso_639_1?: string | null; official?: boolean; name?: string | null }
type TmdbMovie = {
    id: number
    title?: string
    name?: string
    original_title?: string
    original_name?: string
    release_date?: string
    first_air_date?: string
}

export type Trailer = { key: string; russian: boolean }
// spare — запасные трейлеры на случай, если первый на YouTube недоступен.
export type TrailerChoice = Trailer & { spare: Trailer[] }

const maxTrailers = 6

// Сначала русская озвучка, потом русские субтитры, потом язык оригинала. Трейлер важнее тизера.
export function pickTrailers(videos: TmdbVideo[]): TrailerChoice | null {
    const score = (video: TmdbVideo) =>
        (video.iso_639_1 === 'ru' ? (/субтитр|subtitle/i.test(video.name ?? '') ? 4 : 8) : 0) +
        (video.type === 'Trailer' ? 2 : 0) + (video.official ? 1 : 0)
    const known = new Set<string>()
    const [first, ...spare] = videos
        .filter((video) => video.site === 'YouTube' && ['Trailer', 'Teaser'].includes(video.type) &&
            /^[A-Za-z0-9_-]{6,20}$/.test(video.key))
        .sort((a, b) => score(b) - score(a))
        .filter(({ key }) => !known.has(key) && known.add(key))
        .slice(0, maxTrailers)
        .map((video) => ({ key: video.key, russian: video.iso_639_1 === 'ru' }))
    return first ? { ...first, spare } : null
}

// Трейлеры Кинопоиска: ссылка на YouTube и название вроде «Трейлер (дублированный)».
async function loadKpVideos(kpId: number | null): Promise<TmdbVideo[]> {
    if (!kpId) return []
    const doc = await loadDoc(kpId).catch(() => null)
    return (doc?.videos?.trailers ?? []).flatMap(({ url, name }) => {
        const key = /^https:\/\/(?:www\.)?(?:youtube(?:-nocookie)?\.com\/(?:embed\/|v\/|watch\?v=)|youtu\.be\/)([A-Za-z0-9_-]{6,20})/
            .exec(url ?? '')?.[1]
        if (!key) return []
        const russian = /дублир|русск|озвуч|субтитр/i.test(name ?? '')
        return [{
            key, name, site: 'YouTube', type: /тизер|teaser/i.test(name ?? '') ? 'Teaser' : 'Trailer',
            iso_639_1: russian ? 'ru' : null,
        }]
    })
}

async function tmdbRequest<T>(path: string, params: Record<string, string>): Promise<T> {
    let response: Response
    try {
        response = await fetchWithTimeout(`${tmdbApiUrl}${path}?${new URLSearchParams({ language: 'ru-RU', ...params })}`, {
            headers: { Authorization: `Bearer ${tmdbToken}`, Accept: 'application/json' },
            signal: AbortSignal.timeout(6000),
        })
    } catch {
        throw new HttpError(503, 'CATALOG_UNAVAILABLE', 'Кинобаза с трейлерами не отвечает. Попробуйте позже')
    }
    if (!response.ok) {
        console.error(`TMDB: код ${response.status}`)
        throw new HttpError(503, 'CATALOG_UNAVAILABLE', 'Кинобаза с трейлерами не отвечает. Попробуйте позже')
    }
    return await response.json() as T
}

// Номера Кинопоиска TMDB не знает, поэтому фильм ищем по названию и году.
async function loadTmdbVideos(title: string, year: number, kind: Kind, originalTitle: string): Promise<TmdbVideo[]> {
    if (!tmdbToken) return []
    const type = kind === 'movie' ? 'movie' : 'tv'
    return cached(`trailer:${type}:${year}:${normalize(title)}:${normalize(originalTitle)}`, detailsTtlMs, async () => {
        for (const query of new Set([title, originalTitle].filter(Boolean))) {
            const { results } = await tmdbRequest<{ results: TmdbMovie[] }>(`/search/${type}`, { query })
            const match = pickMatch(results.map((found) => ({
                id: found.id,
                kind,
                title: found.title ?? found.name ?? '',
                originalTitle: found.original_title ?? found.original_name ?? '',
                year: Number((found.release_date ?? found.first_air_date ?? '').slice(0, 4)) || null,
                poster: null,
            })), query, year)
            if (!match) continue
            const videos = await tmdbRequest<{ results: TmdbVideo[] }>(`/${type}/${match.id}/videos`,
                { include_video_language: 'ru,en,null' })
            return videos.results
        }
        return []
    })
}

export async function findTrailer(
    title: string, year: number, kind: Kind, originalTitle = '', kpId: number | null = null,
): Promise<TrailerChoice | null> {
    let failure: unknown
    const [tmdb, kinopoisk] = await Promise.all([
        loadTmdbVideos(title, year, kind, originalTitle).catch((error: unknown) => { failure = error; return [] }),
        loadKpVideos(kpId),
    ])
    const videos = [...tmdb, ...kinopoisk]
    let found = pickTrailers(videos)
    // На YouTube ищем, только когда русского трейлера нигде нет: число поисков в день ограничено.
    if (!found?.russian) {
        const extra = await searchRussianTrailers(title, year).catch((error: unknown) => {
            console.error(error instanceof Error ? error.message : 'YouTube не ответил')
            return []
        })
        found = pickTrailers([...videos, ...extra.map(({ key, name }) => ({
            key, name, site: 'YouTube', type: /тизер/i.test(name) ? 'Teaser' : 'Trailer', iso_639_1: 'ru',
        }))])
    }
    if (!found && failure) throw failure
    return found
}

// Трейлер к фильму, которого в каталоге ещё нет.
export async function findCatalogTrailer(kind: Kind, kpId: number): Promise<TrailerChoice | null> {
    const { title, originalTitle, year } = toItem(await loadDoc(kpId))
    return findTrailer(title, year ?? 0, kind, originalTitle, kpId)
}

export async function findRecommendations(
    title: string, year: number, kind: Kind, _poster: string | null, kpId: number | null = null,
): Promise<{ items: CatalogItem[]; tmdbId: number | null }> {
    let id = kpId
    if (!id) {
        const match = await findMatch(title, year, kind)
        if (!match) return { items: [], tmdbId: null }
        id = match.id
    }
    const items = await cached(`kp:recs:${id}`, detailsTtlMs, async () => {
        const doc = await loadDoc(id)
        return (doc.similarMovies ?? [])
            .map(toItem)
            .filter((item) => item.title !== '' && item.id !== id)
            .slice(0, 8)
    })
    return { items, tmdbId: id }
}

export type EpisodeDate = { date: string; season: number; episode: number }
export type SeriesReleases = { last: EpisodeDate | null; next: EpisodeDate | null }

type KpSeason = { number?: number; episodes?: { number?: number; name?: string; airDate?: string }[] }

// Все серии сериала по порядку. У серии без даты date = ''.
function loadEpisodeDates(kpId: number): Promise<EpisodeDate[]> {
    return cached(`kp:dates:${kpId}`, datesTtlMs, async () => {
        const data = await kpRequest<{ docs?: KpSeason[] }>('/v1.4/season', { movieId: String(kpId), limit: '100' })
        return (data.docs ?? [])
            .flatMap(({ number: season = 0, episodes }) => (episodes ?? []).map(({ number: episode = 0, airDate }) => ({
                season,
                episode,
                date: typeof airDate === 'string' && /^\d{4}-\d{2}-\d{2}/.test(airDate) ? airDate.slice(0, 10) : '',
            })))
            .filter(({ season, episode }) => season > 0 && episode > 0)
            .sort((a, b) => a.season - b.season || a.episode - b.episode)
    })
}

// Последняя вышедшая и ближайшая будущая серия.
export async function getSeriesReleases(kpId: number): Promise<SeriesReleases> {
    const today = new Date().toISOString().slice(0, 10)
    const dated = (await loadEpisodeDates(kpId)).filter(({ date }) => date !== '')
    return {
        last: dated.filter(({ date }) => date <= today).at(-1) ?? null,
        next: dated.find(({ date }) => date > today) ?? null,
    }
}

export type SeasonEpisode = { episode: number; name: string; date: string | null }

export async function getSeasonEpisodes(kpId: number, season: number): Promise<SeasonEpisode[]> {
    return cached(`kp:season:${kpId}:${season}`, releasesTtlMs, async () => {
        const data = await kpRequest<{ docs?: KpSeason[] }>(
            '/v1.4/season',
            { movieId: String(kpId), number: String(season) }
        )
        const episodes = data.docs?.[0]?.episodes ?? []
        return episodes
            .filter((ep) => typeof ep.number === 'number' && ep.number > 0)
            .map((ep) => ({
                episode: ep.number as number,
                name: (ep.name ?? '').slice(0, 150),
                date: typeof ep.airDate === 'string' && /^\d{4}-\d{2}-\d{2}/.test(ep.airDate) ? ep.airDate.slice(0, 10) : null,
            }))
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

export async function findWatchProviders(
    _title?: string,
    _year?: number,
    _kind?: Kind,
    _poster?: string | null,
    _tmdbId?: number | null,
): Promise<WatchProvidersResult> {
    return { region: 'RU', link: null, providers: [], tmdbId: null }
}

export async function enrichFromCatalog(
    title: string, year: number, kind: Kind, _poster: string | null, kpId: number | null = null,
): Promise<CatalogDetails | null> {
    let id = kpId
    if (!id) {
        const match = await findMatch(title, year, kind)
        if (!match) return null
        id = match.id
    }
    return getCatalogDetails(kind, id).catch(() => null)
}
