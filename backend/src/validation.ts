const posterPattern = /^\/[A-Za-z0-9_-]+\.(jpg|png)$/

// Имя картинки в TMDB: /1E5baAaEse26fej7uHcjOgEE2t2.jpg. Чужой адрес не пройдёт.
export function isPosterPath(value: unknown): value is string {
    return typeof value === 'string' && value.length <= 100 && posterPattern.test(value)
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

// Новая запись, которую принимает сервер. Владельца здесь нет.
export type CreateMediaInput = {
    title: string
    description: string
    kind: 'movie' | 'series'
    status: 'planned' | 'watching' | 'watched'
    year: number
    rating: number | null
    genre: string
    favorite: boolean
    note: string
    watchedOn: string | null
    runtime: number | null
    position: number | null
    season: number | null
    episode: number | null
    seasonEpisodes: number | null
    watchUrl: string | null
    tmdbPoster: string | null
}

const allowedFields = [
    'title', 'description', 'kind', 'status', 'year', 'rating', 'genre', 'favorite',
    'note', 'watchedOn', 'runtime', 'position', 'season', 'episode', 'seasonEpisodes', 'watchUrl',
    'tmdbPoster',
]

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
    const description = typeof body.description === 'string' ? body.description.trim() : null
    const note = typeof (body.note ?? '') === 'string' ? String(body.note ?? '').trim() : null
    const genre = typeof body.genre === 'string' ? body.genre.trim() : ''
    const { kind, status, year, favorite } = body

    if (title.length < 1 || title.length > 150) fields.title = 'От 1 до 150 символов'
    if (description === null || description.length > 500) fields.description = 'Не длиннее 500 символов'
    if (note === null || note.length > 2000) fields.note = 'Не длиннее 2000 символов'
    if (kind !== 'movie' && kind !== 'series') fields.kind = 'Неизвестный тип'
    if (status !== 'planned' && status !== 'watching' && status !== 'watched') {
        fields.status = 'Неизвестный статус'
    }
    if (!isWholeNumber(year, 1888, 2100)) fields.year = 'Год от 1888 до 2100'
    if (genre === '') fields.genre = 'Выберите жанр'
    if (typeof favorite !== 'boolean') fields.favorite = 'Ожидается true или false'

    const watchedOn = body.watchedOn ?? null
    if (watchedOn !== null && !isDate(watchedOn)) fields.watchedOn = 'Дата в виде ГГГГ-ММ-ДД'

    const watchUrl = body.watchUrl ?? null
    if (watchUrl !== null && !isWatchUrl(watchUrl)) fields.watchUrl = 'Ссылка должна начинаться с https://'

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

    if (Object.keys(fields).length > 0) {
        throw new HttpError(400, 'VALIDATION_ERROR', 'Проверьте поля записи', fields)
    }
    return {
        title, description, kind, status, year, rating, genre, favorite, note,
        watchedOn, runtime, position, season, episode, seasonEpisodes, watchUrl, tmdbPoster,
    } as CreateMediaInput
}

const uuidPattern = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/

export function isUuid(value: unknown): value is string {
    return typeof value === 'string' && uuidPattern.test(value)
}

export const maxPosterItems = 30

// Записи, для которых нужно найти постер.
export function parsePosterIds(value: unknown): string[] {
    const ids = (value as { ids?: unknown } | null)?.ids
    if (!Array.isArray(ids) || ids.length === 0 || ids.length > maxPosterItems ||
        !ids.every(isUuid)) {
        throw new HttpError(400, 'VALIDATION_ERROR', `Нужно от 1 до ${maxPosterItems} записей`)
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

export const maxImportItems = 500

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
            return parseCreateMedia(item)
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
