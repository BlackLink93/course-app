import { apiFetch } from './api'

// Сводка, которую возвращает backend.
export type MediaSummary = {
    total: number
    watched: number
    averageRating: number | null
}

export type SummaryKind = 'all' | 'movie' | 'series'

// Записи не отправляем: сервер сам читает их из базы.
export async function getMediaSummary(
    kind: SummaryKind,
    accessToken: string,
): Promise<MediaSummary> {
    const query = kind === 'all' ? '' : `?kind=${kind}`
    return apiFetch<MediaSummary>(`/api/summary${query}`, accessToken)
}