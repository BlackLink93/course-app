import { apiFetch } from './api'

// Статистика, которую считает backend.
export type MediaStats = {
    total: number
    watched: number
    watching: number
    planned: number
    favorites: number
    averageRating: number | null
    movieMinutes: number
    ratings: number[]
    genres: { id: string; name: string; watched: number; averageRating: number | null }[]
    months: Record<string, number>
    best: { id: string; title: string; rating: number }[]
}

export type StatsKind = 'all' | 'movie' | 'series'

// Записи не отправляем: сервер сам читает их из базы.
export async function getStats(kind: StatsKind, accessToken: string): Promise<MediaStats> {
    const query = kind === 'all' ? '' : `?kind=${kind}`
    return apiFetch<MediaStats>(`/api/summary${query}`, accessToken)
}
