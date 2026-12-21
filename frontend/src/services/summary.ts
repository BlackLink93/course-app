import type { MediaItem } from '../types/media'

// Сводка, которую возвращает backend.
export type MediaSummary = {
    total: number
    watched: number
    averageRating: number | null
}

const apiBaseUrl = import.meta.env.VITE_API_BASE_URL

export async function getMediaSummary(items: MediaItem[]): Promise<MediaSummary> {
    let response: Response
    try {
        response = await fetch(`${apiBaseUrl}/api/summary/media`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            // Серверу нужны только статус и оценка.
            body: JSON.stringify({
                items: items.map(({ status, rating }) => ({ status, rating })),
            }),
        })
    } catch {
        // Сервер не запущен или недоступен.
        throw new Error('Сервер сводки недоступен. Записи при этом работают как обычно.')
    }

    const payload = await response.json().catch(() => null)
    if (!response.ok) {
        throw new Error(payload?.error?.message ?? `Ошибка API: ${response.status}`)
    }
    return payload.data as MediaSummary
}