import { apiFetch } from './api'

export type TmdbComparisonItem = {
    id: string
    title: string
    rating: number
    tmdbRating: number
    diff: number
}

// Статистика, которую считает backend.
export type MediaStats = {
    total: number
    watched: number
    watching: number
    planned: number
    dropped: number
    favorites: number
    rewatches: number
    watchedWithoutDate: number
    averageRating: number | null
    movieMinutes: number
    seriesEpisodes: number
    seriesMinutes: number
    totalMinutes: number
    ratings: number[]
    genres: { id: string; name: string; watched: number; averageRating: number | null }[]
    months: Record<string, number>
    days: Record<string, number>
    years: number[]
    best: { id: string; title: string; rating: number }[]
    vsTmdb: {
        count: number
        avgDiff: number | null
        higher: TmdbComparisonItem[]
        lower: TmdbComparisonItem[]
    }
}

export type StatsKind = 'all' | 'movie' | 'series'

// Записи не отправляем: сервер сам читает их из базы.
export async function getStats(kind: StatsKind, year: number | null = null): Promise<MediaStats> {
    const params = new URLSearchParams()
    if (kind !== 'all') params.set('kind', kind)
    if (year !== null) params.set('year', String(year))
    const query = params.toString()
    return apiFetch<MediaStats>(`/api/summary${query ? `?${query}` : ''}`)
}
