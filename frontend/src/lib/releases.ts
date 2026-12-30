import type { MediaItem } from '../types/media'

export type EpisodeDate = { date: string; season: number; episode: number }
export type Release = { id: string; last: EpisodeDate | null; next: EpisodeDate | null }
export type ReleaseCard = { item: MediaItem; episode: EpisodeDate; days: number }

const freshDays = 14
const soonDays = 30

// Сколько дней от одной даты до другой: 2026-12-29 → 2027-01-01 = 3.
export function daysBetween(from: string, to: string): number {
    return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000)
}

// Человек ещё не видел эту серию?
function isAhead(item: MediaItem, episode: EpisodeDate): boolean {
    if (item.episodes[episode.season]?.includes(episode.episode)) return false
    if (item.season !== null) {
        return episode.season > item.season ||
            (episode.season === item.season && episode.episode > (item.episode ?? 0))
    }
    return item.watchedOn === null || episode.date > item.watchedOn
}

export function releaseKey({ item, episode }: Pick<ReleaseCard, 'item' | 'episode'>): string {
    return `${item.id}:${episode.season}:${episode.episode}`
}

// Вышло за последние две недели или выйдет в ближайший месяц.
// Дни отрицательные — серия уже вышла.
export function pickReleases(items: MediaItem[], releases: Release[], today: string, hidden: string[]): ReleaseCard[] {
    const byId = new Map(items.map((item) => [item.id, item]))
    const hiddenSet = new Set(hidden)
    return releases.flatMap(({ id, last, next }) => {
        const item = byId.get(id)
        if (!item || (item.status !== 'watching' && item.status !== 'watched')) return []
        return [last, next].flatMap((episode) => {
            if (!episode) return []
            const days = daysBetween(today, episode.date)
            if (days < -freshDays || days > soonDays || !isAhead(item, episode)) return []
            return hiddenSet.has(releaseKey({ item, episode })) ? [] : [{ item, episode, days }]
        })
    }).sort((a, b) => a.days - b.days)
}

export function releaseWhen(days: number, date: string): string {
    if (days === 0) return 'Сегодня'
    if (days === 1) return 'Завтра'
    if (days === -1) return 'Вышла вчера'
    const [year, month, day] = date.split('-').map(Number)
    const text = new Date(year, month - 1, day).toLocaleDateString('ru-RU', { day: 'numeric', month: 'long' })
    return days < 0 ? `Вышла ${text}` : `Выйдет ${text}`
}
