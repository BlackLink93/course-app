import { countryGroups, fameVotes } from './randomFilter.js'
import type { RandomFilter } from './randomFilter.js'

// Имя картинки в TMDB (/1E5baAaEse26fej7uHcjOgEE2t2.jpg) или полный адрес постера.
// Полный адрес — только с серверов, откуда приходят постеры Кинопоиска.
// Тот же список: img-src во frontend/vite.config.ts и private.is_poster в базе.
const posterPattern = /^\/[A-Za-z0-9_-]+\.(jpg|png)$/
const posterUrlPattern =
    /^https:\/\/(image\.tmdb\.org|image\.openmoviedb\.com|([a-z0-9-]+\.)+yandex\.net)\/[A-Za-z0-9._~%/-]+$/

export function isPosterPath(value: unknown): value is string {
    return typeof value === 'string' && value.length <= 300 &&
        (posterPattern.test(value) || posterUrlPattern.test(value))
}

export function getMaxYear(): number {
    return Math.min(2100, new Date().getFullYear() + 5)
}

// Ошибка с HTTP-кодом. fields — пояснения к отдельным полям формы.
export class HttpError extends Error {
    constructor(
        public status: number,
        public code: string,
        message: string,
        public fields?: Record<string, string>,
    ) {
        super(message)
    }
}

export type WatchStatus = 'planned' | 'watching' | 'watched' | 'dropped'

// Новая запись, которую принимает сервер. Владельца здесь нет.
export type CreateMediaInput = {
    title: string
    originalTitle: string
    description: string
    kind: 'movie' | 'series'
    status: WatchStatus
    year: number
    rating: number | null
    genre: string
    extraGenres: string[]
    favorite: boolean
    note: string
    watchedOn: string | null
    runtime: number | null
    position: number | null
    season: number | null
    episode: number | null
    seasonEpisodes: number | null
    watchUrl: string | null
    // Номер фильма на Кинопоиске.
    sourceId: string | null
    // Просмотренные серии: { "1": [1, 2, 3] } — первый сезон, серии 1–3.
    episodes: Record<string, number[]>
    tmdbPoster: string | null
    tmdbId: number | null
    tmdbRating: number | null
    director: string
    cast: string
    rewatchCount: number
}

const allowedFields = [
    'title', 'originalTitle', 'description', 'kind', 'status', 'year', 'rating',
    'genre', 'extraGenres', 'favorite', 'note', 'watchedOn', 'runtime', 'position',
    'season', 'episode', 'seasonEpisodes', 'watchUrl', 'sourceId', 'episodes', 'tmdbPoster',
    'tmdbId', 'tmdbRating', 'director', 'cast', 'rewatchCount',
]

const allowedStatuses: WatchStatus[] = ['planned', 'watching', 'watched', 'dropped']

function isWholeNumber(value: unknown, min: number, max: number): value is number {
    return typeof value === 'number' && Number.isInteger(value) && value >= min && value <= max
}

// Настоящая дата вида 2026-12-29. 30 февраля не пройдёт.
function isDate(value: unknown): value is string {
    if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
    const date = new Date(`${value}T00:00:00Z`)
    return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value)
}

// Ссылка на фильм: только https, без пробелов, не длиннее 1000 символов.
function isWatchUrl(value: unknown): value is string {
    return typeof value === 'string' && value.length <= 1000 &&
        /^https:\/\/\S+$/.test(value) && URL.canParse(value)
}

// Номер фильма на Кинопоиске: только цифры.
function isSourceId(value: unknown): value is string {
    return typeof value === 'string' && /^[1-9]\d{0,9}$/.test(value)
}

const maxEpisodesLength = 40_000

// Просмотренные серии. Возвращает порядок по возрастанию без повторов, а для негодных данных — null.
export function parseEpisodes(value: unknown): Record<string, number[]> | null {
    if (value === undefined || value === null) return {}
    if (typeof value !== 'object' || Array.isArray(value)) return null
    const result: Record<string, number[]> = {}
    for (const [season, list] of Object.entries(value)) {
        if (!/^[1-9]\d{0,2}$/.test(season) || Number(season) > 100 || !Array.isArray(list) ||
            !list.every((episode) => isWholeNumber(episode, 1, 2000))) return null
        if (list.length > 0) result[season] = [...new Set<number>(list)].sort((a, b) => a - b)
    }
    return JSON.stringify(result).length <= maxEpisodesLength ? result : null
}

// Проверяет тело запроса и возвращает только разрешённые поля.
export function parseCreateMedia(value: unknown): CreateMediaInput {
    if (!value || typeof value !== 'object' || Array.isArray(value)) {
        throw new HttpError(400, 'VALIDATION_ERROR', 'Ожидается JSON-объект')
    }
    const body = value as Record<string, unknown>
    const fields: Record<string, string> = {}

    // Лишние поля, например owner_id, сервер не принимает.
    for (const name of Object.keys(body)) {
        if (!allowedFields.includes(name)) fields[name] = 'Это поле передавать нельзя'
    }

    const title = typeof body.title === 'string' ? body.title.trim() : ''
    const originalTitle = typeof (body.originalTitle ?? '') === 'string'
        ? String(body.originalTitle ?? '').trim() : null
    const description = typeof body.description === 'string' ? body.description.trim() : null
    const note = typeof (body.note ?? '') === 'string' ? String(body.note ?? '').trim() : null
    const director = typeof (body.director ?? '') === 'string'
        ? String(body.director ?? '').trim() : null
    const cast = typeof (body.cast ?? '') === 'string'
        ? String(body.cast ?? '').trim() : null
    const genre = typeof body.genre === 'string' ? body.genre.trim() : ''
    const { kind, status, year, favorite } = body
    const maxYear = getMaxYear()

    if (title.length < 1 || title.length > 150) fields.title = 'От 1 до 150 символов'
    if (originalTitle === null || originalTitle.length > 150) {
        fields.originalTitle = 'Не длиннее 150 символов'
    }
    if (description === null || description.length > 500) fields.description = 'Не длиннее 500 символов'
    if (note === null || note.length > 2000) fields.note = 'Не длиннее 2000 символов'
    if (director === null || director.length > 150) fields.director = 'Не длиннее 150 символов'
    if (cast === null || cast.length > 300) fields.cast = 'Не длиннее 300 символов'
    if (kind !== 'movie' && kind !== 'series') fields.kind = 'Неизвестный тип'
    if (typeof status !== 'string' || !allowedStatuses.includes(status as WatchStatus)) {
        fields.status = 'Неизвестный статус'
    }
    if (!isWholeNumber(year, 1888, maxYear)) fields.year = `Год от 1888 до ${maxYear}`
    if (genre === '') fields.genre = 'Выберите жанр'
    if (typeof favorite !== 'boolean') fields.favorite = 'Ожидается true или false'

    let extraGenres: string[] = []
    if (body.extraGenres !== undefined && body.extraGenres !== null) {
        if (!Array.isArray(body.extraGenres) || body.extraGenres.length > 5 ||
            !body.extraGenres.every((item) => typeof item === 'string' && item.trim() !== '')) {
            fields.extraGenres = 'До 5 дополнительных жанров'
        } else {
            extraGenres = [...new Set(body.extraGenres.map((item) => item.trim()))]
                .filter((id) => id !== genre)
        }
    }

    const watchedOn = body.watchedOn ?? null
    if (watchedOn !== null && !isDate(watchedOn)) fields.watchedOn = 'Дата в виде ГГГГ-ММ-ДД'

    const watchUrl = body.watchUrl ?? null
    if (watchUrl !== null && !isWatchUrl(watchUrl)) fields.watchUrl = 'Ссылка должна начинаться с https://'

    const rawSourceId = typeof body.sourceId === 'string' ? body.sourceId.trim() : body.sourceId
    const sourceId = rawSourceId === undefined || rawSourceId === null || rawSourceId === '' ? null : rawSourceId
    if (sourceId !== null && !isSourceId(sourceId)) fields.sourceId = 'Номер на Кинопоиске состоит из цифр'

    const episodes = parseEpisodes(body.episodes)
    if (episodes === null) fields.episodes = 'Неверный список серий'

    const tmdbPoster = body.tmdbPoster ?? null
    if (tmdbPoster !== null && !isPosterPath(tmdbPoster)) fields.tmdbPoster = 'Неверный адрес постера'

    // Необязательные числа: нет значения — null.
    function optionalNumber(name: string, min: number, max: number): number | null {
        const number = body[name] ?? null
        if (number === null) return null
        if (isWholeNumber(number, min, max)) return number
        fields[name] = `Целое число от ${min} до ${max}`
        return null
    }
    const rating = optionalNumber('rating', 1, 10)
    const runtime = optionalNumber('runtime', 1, 1000)
    const position = optionalNumber('position', 0, 1000)
    const season = optionalNumber('season', 1, 100)
    const episode = optionalNumber('episode', 0, 2000)
    const seasonEpisodes = optionalNumber('seasonEpisodes', 1, 2000)
    const tmdbId = optionalNumber('tmdbId', 1, 2_000_000_000)
    const rewatchCount = optionalNumber('rewatchCount', 0, 999) ?? 0

    let tmdbRating: number | null = null
    if (body.tmdbRating !== undefined && body.tmdbRating !== null) {
        if (typeof body.tmdbRating === 'number' && Number.isFinite(body.tmdbRating) &&
            body.tmdbRating >= 0 && body.tmdbRating <= 10) {
            tmdbRating = Math.round(body.tmdbRating * 10) / 10
        } else {
            fields.tmdbRating = 'Число от 0 до 10'
        }
    }

    if (runtime !== null && position !== null && position > runtime) {
        fields.position = 'Не больше длительности фильма'
    }
    if (seasonEpisodes !== null && episode !== null && episode > seasonEpisodes) {
        fields.episode = 'Не больше числа серий в сезоне'
    }

    if (Object.keys(fields).length > 0) {
        throw new HttpError(400, 'VALIDATION_ERROR', 'Проверьте поля записи', fields)
    }
    return {
        title, originalTitle, description, kind, status, year, rating, genre, extraGenres,
        favorite, note, watchedOn, runtime, position, season, episode, seasonEpisodes,
        watchUrl, sourceId, episodes, tmdbPoster, tmdbId, tmdbRating, director, cast, rewatchCount,
    } as CreateMediaInput
}

const uuidPattern = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/

export function isUuid(value: unknown): value is string {
    return typeof value === 'string' && uuidPattern.test(value)
}

export const maxPosterItems = 30
export const maxEnrichItems = 15

// Записи, для которых нужно найти постер.
export function parsePosterIds(value: unknown): string[] {
    const ids = (value as { ids?: unknown } | null)?.ids
    if (!Array.isArray(ids) || ids.length === 0 || ids.length > maxPosterItems ||
        !ids.every(isUuid)) {
        throw new HttpError(400, 'VALIDATION_ERROR', `Нужно от 1 до ${maxPosterItems} записей`)
    }
    return ids
}

// Записи, для которых нужно дозаполнить метаданные из кинобазы.
export function parseEnrichIds(value: unknown): string[] {
    const ids = (value as { ids?: unknown } | null)?.ids
    if (!Array.isArray(ids) || ids.length === 0 || ids.length > maxEnrichItems ||
        !ids.every(isUuid)) {
        throw new HttpError(400, 'VALIDATION_ERROR', `Нужно от 1 до ${maxEnrichItems} записей`)
    }
    return ids
}

// Название для поиска в кинобазе.
export function parseSearch(value: unknown): string {
    const query = typeof value === 'string' ? value.trim() : ''
    if (query.length < 2 || query.length > 150) {
        throw new HttpError(400, 'VALIDATION_ERROR', 'Введите от 2 до 150 символов')
    }
    return query
}

// Фильтры случайного выбора: ?kind=movie&genre=comedy&minutes=100. Любой можно не указывать.
export function parseRandomFilter(query: Record<string, unknown>): RandomFilter {
    const { kind, genre, minutes, fame = 'known', country, from, to, rating = '7' } = query
    const isYear = (value: unknown) => value === undefined || (typeof value === 'string' && /^(19|20)\d{2}$/.test(value))
    const valid = (kind === undefined || kind === 'movie' || kind === 'series') &&
        (genre === undefined || (typeof genre === 'string' && /^[a-z-]{2,30}$/.test(genre))) &&
        (minutes === undefined || (typeof minutes === 'string' && /^[1-9]\d{0,2}$/.test(minutes))) &&
        typeof fame === 'string' && Object.hasOwn(fameVotes, fame) &&
        (country === undefined || (typeof country === 'string' && Object.hasOwn(countryGroups, country))) &&
        isYear(from) && isYear(to) &&
        typeof rating === 'string' && /^[1-9]$/.test(rating)
    if (!valid) throw new HttpError(400, 'VALIDATION_ERROR', 'Проверьте фильтры')
    return {
        kind: (kind ?? null) as RandomFilter['kind'],
        genre: (genre ?? null) as string | null,
        minutes: minutes ? Number(minutes) : null,
        fame: fame as RandomFilter['fame'],
        country: (country ?? null) as RandomFilter['country'],
        from: from ? Number(from) : null,
        to: to ? Number(to) : null,
        rating: Number(rating),
    }
}

export const maxImportItems = 500

// В копиях от 30.12.2026 была отдельная ссылка на видео. Теперь ссылка одна — watchUrl.
function fromOldBackup(value: unknown): unknown {
    if (!value || typeof value !== 'object' || !('streamUrl' in value)) return value
    const { streamUrl, ...item } = value as Record<string, unknown>
    return { ...item, watchUrl: item.watchUrl ?? streamUrl ?? null }
}

// Проверяет файл резервной копии. Ошибка называет номер записи.
export function parseImport(value: unknown): CreateMediaInput[] {
    const items = (value as { items?: unknown } | null)?.items
    if (!Array.isArray(items) || items.length === 0) {
        throw new HttpError(400, 'VALIDATION_ERROR', 'В файле нет записей')
    }
    if (items.length > maxImportItems) {
        throw new HttpError(400, 'VALIDATION_ERROR', `За один раз можно не больше ${maxImportItems} записей`)
    }
    return items.map((item, index) => {
        try {
            return parseCreateMedia(fromOldBackup(item))
        } catch (error) {
            if (!(error instanceof HttpError)) throw error
            const details = Object.entries(error.fields ?? {})
                .map(([name, text]) => `${name}: ${text}`).join(', ')
            throw new HttpError(400, 'VALIDATION_ERROR',
                `Запись ${index + 1}: ${details || error.message}`)
        }
    })
}

// Одинаковыми считаем записи с тем же названием, годом и типом.
export function mediaKey(title: string, year: number, kind: string): string {
    return `${title.trim().toLowerCase()}|${year}|${kind}`
}

export type SummaryKind = 'all' | 'movie' | 'series'

// Проверяет ?kind=... в адресе сводки. Не указан — считаем всё.
export function parseSummaryKind(value: unknown): SummaryKind {
    if (value === undefined) return 'all'
    if (value === 'movie' || value === 'series') return value
    throw new HttpError(400, 'VALIDATION_ERROR', 'kind может быть только movie или series')
}

// Проверяет ?year=... в адресе сводки. Не указан — за всё время.
export function parseSummaryYear(value: unknown): number | null {
    if (value === undefined || value === '') return null
    if (typeof value === 'string' && /^\d{4}$/.test(value)) {
        const year = Number(value)
        if (year >= 2000 && year <= 2100) return year
    }
    throw new HttpError(400, 'VALIDATION_ERROR', 'year должен быть годом от 2000 до 2100')
}
