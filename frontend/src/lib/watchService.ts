import { useSyncExternalStore } from 'react'
import type { MediaItem } from '../types/media'
import { kinopoiskUrl } from './kinopoisk'

type Film = Pick<MediaItem, 'kind' | 'sourceId' | 'title' | 'year'>
type WatchService = { id: string; name: string; url: (item: Film) => string }

// «Дюна 2021», «Декстер сериал»: так видеосервисы находят точнее.
function query({ kind, title, year }: Film): string {
    return kind === 'series' ? `${title.trim()} сериал` : `${title.trim()} ${year}`
}

const search = (address: string, name: string, text: string) => `${address}?${new URLSearchParams({ [name]: text })}`

// Сервисы, у которых поиск открывается по ссылке. В кинотеатрах ищем только по названию.
export const watchServices: WatchService[] = [
    { id: 'rutube', name: 'RUTUBE', url: (item) => search('https://rutube.ru/search/', 'query', query(item)) },
    { id: 'vk', name: 'VK Видео', url: (item) => search('https://vkvideo.ru/', 'q', query(item)) },
    { id: 'youtube', name: 'YouTube', url: (item) => search('https://www.youtube.com/results', 'search_query', query(item)) },
    { id: 'ivi', name: 'Иви', url: (item) => search('https://www.ivi.ru/search/', 'ivi_search', item.title.trim()) },
    { id: 'kinopoisk', name: 'Кинопоиск', url: kinopoiskUrl },
]

// Выбор хранится на устройстве, как и оформление.
const storageKey = 'kinovecher-watch-service'
const listeners = new Set<() => void>()
let chosen: string | null = null
try { chosen = localStorage.getItem(storageKey) } catch { /* память браузера закрыта */ }

export function setWatchService(id: string): void {
    chosen = id
    try { localStorage.setItem(storageKey, id) } catch { /* запомним до закрытия вкладки */ }
    listeners.forEach((listener) => listener())
}

function subscribe(listener: () => void) {
    listeners.add(listener)
    return () => { listeners.delete(listener) }
}

export function useWatchService(): WatchService | null {
    const id = useSyncExternalStore(subscribe, () => chosen)
    return watchServices.find((service) => service.id === id) ?? null
}
