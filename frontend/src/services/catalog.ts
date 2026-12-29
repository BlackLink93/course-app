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
}

export type CatalogDetails = CatalogItem & {
    genre: string | null
    description: string
    runtime: number | null
    seasons: Record<string, number>
}

export function searchCatalog(query: string, accessToken: string): Promise<CatalogItem[]> {
    return apiFetch(`/api/catalog?${new URLSearchParams({ q: query })}`, accessToken)
}

export function getCatalogDetails(item: CatalogItem, accessToken: string): Promise<CatalogDetails> {
    return apiFetch(`/api/catalog/${item.kind}/${item.id}`, accessToken)
}

// Сколько записей сервер обрабатывает за один запрос.
const chunkSize = 30

// Ищет постеры для записей без картинки, возвращает число найденных.
export async function findPosters(ids: string[], accessToken: string): Promise<number> {
    let found = 0
    for (let from = 0; from < ids.length; from += chunkSize) {
        const result = await apiFetch<Record<string, string>>('/api/media/posters', accessToken, {
            method: 'POST',
            body: JSON.stringify({ ids: ids.slice(from, from + chunkSize) }),
        })
        found += Object.keys(result).length
    }
    return found
}

export type Trailer = { key: string; russian: boolean }

export function getTrailer(id: string, accessToken: string): Promise<Trailer | null> {
    return apiFetch(`/api/media/${id}/trailer`, accessToken)
}

export function tmdbImage(poster: string, size: 'w92' | 'w500'): string {
    return `https://image.tmdb.org/t/p/${size}${poster}`
}
