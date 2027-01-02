import type { Release } from '../lib/releases'
import type { MediaKind } from '../types/media'
import { apiFetch } from './api'

// Поиск фильмов идёт через наш сервер: ключ кинобазы браузер не видит.
export type CatalogItem = {
    id: number
    kind: MediaKind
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

export type SeasonEpisode = { episode: number; name: string; date: string | null }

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
}

export function searchCatalog(query: string): Promise<CatalogItem[]> {
    return apiFetch(`/api/catalog?${new URLSearchParams({ q: query })}`)
}

export type RandomItem = CatalogItem & {
    genres: string[]
    countries: string[]
    runtime: number | null
    votes: number
    description: string
}

// Пачка случайных вариантов из всей кинобазы. Пустые фильтры не отправляем.
export function getRandomItems(filter: Record<string, string | number>): Promise<RandomItem[]> {
    const query = new URLSearchParams()
    for (const [name, value] of Object.entries(filter)) {
        if (value) query.set(name, String(value))
    }
    return apiFetch(`/api/catalog/random?${query}`)
}

export function getCatalogDetails(kind: MediaKind, id: number): Promise<CatalogDetails> {
    return apiFetch(`/api/catalog/${kind}/${id}`)
}

export function getSeasonEpisodes(tmdbId: number, season: number): Promise<SeasonEpisode[]> {
    return apiFetch(`/api/catalog/series/${tmdbId}/seasons/${season}`)
}

// Номер на Кинопоиске для записи, у которой его ещё нет. null — не нашёлся.
export function getKinopoiskId(id: string): Promise<string | null> {
    return apiFetch(`/api/media/${id}/kinopoisk`)
}

// Сколько записей сервер обрабатывает за один запрос.
const chunkSize = 30
const enrichChunkSize = 15

// Ищет постеры для записей без картинки, возвращает число найденных.
export async function findPosters(ids: string[]): Promise<number> {
    let found = 0
    for (let from = 0; from < ids.length; from += chunkSize) {
        const result = await apiFetch<Record<string, string>>('/api/media/posters', undefined, {
            method: 'POST',
            body: JSON.stringify({ ids: ids.slice(from, from + chunkSize) }),
        })
        found += Object.keys(result).length
    }
    return found
}

// Дозаполняет метаданные из кинобазы (режиссёр, актёры, рейтинг, длительность, постер, жанры).
export async function enrichEntries(ids: string[]): Promise<number> {
    let updated = 0
    for (let from = 0; from < ids.length; from += enrichChunkSize) {
        const result = await apiFetch<{ updated: number; total: number }>('/api/media/enrich', undefined, {
            method: 'POST',
            body: JSON.stringify({ ids: ids.slice(from, from + enrichChunkSize) }),
        })
        updated += result.updated
    }
    return updated
}

// Даты серий для сериалов, которые человек смотрит или уже досмотрел.
export function getReleases(): Promise<Release[]> {
    return apiFetch('/api/releases')
}

export type Trailer = { key: string; russian: boolean }
// spare — запасные трейлеры, если первый на YouTube недоступен.
export type TrailerChoice = Trailer & { spare?: Trailer[] }

export function getTrailer(id: string): Promise<TrailerChoice | null> {
    return apiFetch(`/api/media/${id}/trailer`)
}

export function getCatalogTrailer(kind: MediaKind, id: number): Promise<TrailerChoice | null> {
    return apiFetch(`/api/catalog/${kind}/${id}/trailer`)
}

export function getRecommendations(id: string): Promise<CatalogItem[]> {
    return apiFetch(`/api/media/${id}/recommendations`)
}

export function getWatchProviders(id: string): Promise<WatchProvidersResult> {
    return apiFetch(`/api/media/${id}/providers`)
}

export function tmdbImage(poster: string, size: 'w92' | 'w500'): string {
    if (poster.startsWith('https://')) return poster
    return `https://image.tmdb.org/t/p/${size}${poster}`
}
