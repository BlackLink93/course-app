import type { SummaryMedia } from './summary.js'

// Ошибка с HTTP-кодом и кодом для фронтенда.
export class HttpError extends Error {
    constructor(public status: number, public code: string, message: string) {
        super(message)
    }
}

const statuses = ['planned', 'watching', 'watched']

// Проверка одной записи: статус из списка, оценка — целое число от 1 до 10.
function isSummaryMedia(value: unknown): value is SummaryMedia {
    if (!value || typeof value !== 'object') return false
    const item = value as { status?: unknown; rating?: unknown }
    return typeof item.status === 'string'
        && statuses.includes(item.status)
        && typeof item.rating === 'number'
        && Number.isInteger(item.rating)
        && item.rating >= 1
        && item.rating <= 10
}

// Проверка всего тела запроса: { items: [...] }.
export function parseSummaryBody(value: unknown): SummaryMedia[] {
    if (!value || typeof value !== 'object') {
        throw new HttpError(400, 'VALIDATION_ERROR', 'Ожидается JSON-объект')
    }
    const items = (value as { items?: unknown }).items
    if (!Array.isArray(items) || items.length > 500) {
        throw new HttpError(400, 'VALIDATION_ERROR', 'items должен быть массивом до 500 элементов')
    }
    if (!items.every(isSummaryMedia)) {
        throw new HttpError(400, 'VALIDATION_ERROR', 'Проверьте поля элементов')
    }
    return items
}