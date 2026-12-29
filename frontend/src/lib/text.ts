import type { MediaItem, MediaKind, WatchStatus } from '../types/media'

export const minYear = 1888
export const maxYear = Math.min(2100, new Date().getFullYear() + 5)

export const kindLabels: Record<MediaKind, string> = {
    movie: 'Фильм',
    series: 'Сериал',
}

export const statusLabels: Record<WatchStatus, string> = {
    planned: 'Буду смотреть',
    watching: 'Смотрю',
    watched: 'Просмотрено',
    dropped: 'Брошено',
}

// Русское окончание после числа: 1 фильм, 2 фильма, 5 фильмов.
export function plural(count: number, one: string, few: string, many: string): string {
    const tens = count % 100
    const units = count % 10
    if (tens >= 11 && tens <= 14) return `${count} ${many}`
    if (units === 1) return `${count} ${one}`
    if (units >= 2 && units <= 4) return `${count} ${few}`
    return `${count} ${many}`
}

export function errorText(error: unknown, fallback: string): string {
    return error instanceof Error && error.message ? error.message : fallback
}

// Сегодняшний день по часам пользователя в виде 2026-12-29.
export function today(): string {
    const now = new Date()
    const month = String(now.getMonth() + 1).padStart(2, '0')
    const day = String(now.getDate()).padStart(2, '0')
    return `${now.getFullYear()}-${month}-${day}`
}

// 2026-12-29 → «29 декабря 2026 г.»
export function formatDate(value: string): string {
    const [year, month, day] = value.split('-').map(Number)
    return new Date(year, month - 1, day).toLocaleDateString('ru-RU', {
        day: 'numeric', month: 'long', year: 'numeric',
    })
}

// 155 → «2 ч 35 мин»
export function formatMinutes(minutes: number): string {
    const hours = Math.floor(minutes / 60)
    const rest = minutes % 60
    if (hours === 0) return `${rest} мин`
    return rest === 0 ? `${hours} ч` : `${hours} ч ${rest} мин`
}

// Где остановился: текст и доля для полосы (null — доля неизвестна).
export function getProgress(item: MediaItem): { text: string; share: number | null } {
    if (item.kind === 'series') {
        const season = item.season ?? 1
        const episode = item.episode ?? 0
        const total = item.seasonEpisodes
        return {
            text: episode === 0
                ? `${season} сезон, ещё не начат`
                : `${season} сезон, ${episode} серия${total ? ` из ${total}` : ''}`,
            share: total ? Math.min(episode / total, 1) : null,
        }
    }
    const position = item.position ?? 0
    if (!item.runtime) {
        return { text: position > 0 ? `остановился на ${formatMinutes(position)}` : 'начат', share: null }
    }
    const left = Math.max(item.runtime - position, 0)
    return {
        text: left === 0 ? 'досмотрен до конца' : `осталось ${formatMinutes(left)}`,
        share: Math.min(position / item.runtime, 1),
    }
}
