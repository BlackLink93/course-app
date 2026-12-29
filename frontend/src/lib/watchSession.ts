import type { MediaItem } from '../types/media'

const storageKey = 'kinovecher-watch-session-v1'
const maxSessionAgeMs = 24 * 60 * 60 * 1000

export type WatchSession = {
    mediaId: string
    title: string
    startedAt: number
    initialPosition: number
}

// Официальный поиск фильма или сериала на Кинопоиске по названию и году.
export function kinopoiskSearchUrl(title: string, year: number): string {
    const query = `${title.trim()} ${year}`.trim()
    return `https://www.kinopoisk.ru/index.php?${new URLSearchParams({ kp_query: query })}`
}

export function startWatchSession(item: Pick<MediaItem, 'id' | 'title' | 'position'>): void {
    const session: WatchSession = {
        mediaId: item.id,
        title: item.title,
        startedAt: Date.now(),
        initialPosition: item.position ?? 0,
    }
    try {
        localStorage.setItem(storageKey, JSON.stringify(session))
    } catch {
        // Память браузера закрыта — просто не запоминаем сессию.
    }
}

export function readWatchSession(): WatchSession | null {
    try {
        const raw = localStorage.getItem(storageKey)
        if (!raw) return null
        const parsed = JSON.parse(raw) as Partial<WatchSession>
        if (typeof parsed.mediaId !== 'string' || typeof parsed.startedAt !== 'number') {
            clearWatchSession()
            return null
        }
        if (Date.now() - parsed.startedAt > maxSessionAgeMs) {
            clearWatchSession()
            return null
        }
        return {
            mediaId: parsed.mediaId,
            title: typeof parsed.title === 'string' ? parsed.title : '',
            startedAt: parsed.startedAt,
            initialPosition: typeof parsed.initialPosition === 'number' ? parsed.initialPosition : 0,
        }
    } catch {
        return null
    }
}

export function clearWatchSession(): void {
    try {
        localStorage.removeItem(storageKey)
    } catch { /* ignore */ }
}

export function elapsedMinutes(session: WatchSession, now = Date.now()): number {
    return Math.max(0, Math.floor((now - session.startedAt) / 60_000))
}

export function estimateWatchedMinute(
    session: WatchSession,
    runtime: number | null,
    now = Date.now(),
): number {
    const total = session.initialPosition + elapsedMinutes(session, now)
    return Math.min(total, runtime ?? 1000)
}
