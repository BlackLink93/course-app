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
    rating: number
    genre: string
    favorite: boolean
}

const allowedFields = [
    'title', 'description', 'kind', 'status', 'year', 'rating', 'genre', 'favorite',
]

function isWholeNumber(value: unknown, min: number, max: number): value is number {
    return typeof value === 'number' && Number.isInteger(value) && value >= min && value <= max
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
    const genre = typeof body.genre === 'string' ? body.genre.trim() : ''
    const { kind, status, year, rating, favorite } = body

    if (title.length < 3 || title.length > 100) fields.title = 'От 3 до 100 символов'
    if (description === null || description.length > 500) fields.description = 'Не длиннее 500 символов'
    if (kind !== 'movie' && kind !== 'series') fields.kind = 'Неизвестный тип'
    if (status !== 'planned' && status !== 'watching' && status !== 'watched') {
        fields.status = 'Неизвестный статус'
    }
    if (!isWholeNumber(year, 1888, 2100)) fields.year = 'Год от 1888 до 2100'
    if (!isWholeNumber(rating, 1, 10)) fields.rating = 'Целое число от 1 до 10'
    if (genre === '') fields.genre = 'Выберите жанр'
    if (typeof favorite !== 'boolean') fields.favorite = 'Ожидается true или false'

    if (Object.keys(fields).length > 0) {
        throw new HttpError(400, 'VALIDATION_ERROR', 'Проверьте поля записи', fields)
    }
    return { title, description, kind, status, year, rating, genre, favorite } as CreateMediaInput
}


export type SummaryKind = 'all' | 'movie' | 'series'

// Проверяет ?kind=... в адресе сводки. Не указан — считаем всё.
export function parseSummaryKind(value: unknown): SummaryKind {
    if (value === undefined) return 'all'
    if (value === 'movie' || value === 'series') return value
    throw new HttpError(400, 'VALIDATION_ERROR', 'kind может быть только movie или series')
}