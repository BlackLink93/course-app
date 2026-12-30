import type { MediaItem } from '../types/media'

// Номер фильма из ссылки Кинопоиска: https://www.kinopoisk.ru/film/435/ → 435.
export function extractKinopoiskId(text: string): string | null {
    return text.match(/kinopoisk\.ru\/(?:film|series)\/([1-9]\d{0,9})(?:\D|$)/i)?.[1] ?? null
}

// Точная страница фильма. Пока номера нет — поиск по названию и году.
export function kinopoiskUrl({ kind, sourceId, title, year }: Pick<MediaItem, 'kind' | 'sourceId' | 'title' | 'year'>): string {
    if (sourceId) return `https://www.kinopoisk.ru/${kind === 'series' ? 'series' : 'film'}/${sourceId}/`
    return `https://www.kinopoisk.ru/index.php?${new URLSearchParams({ kp_query: `${title.trim()} ${year}` })}`
}
