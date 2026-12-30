import { releaseKey } from './releases'
import type { ReleaseCard } from './releases'

// Уведомления о новых сериях. Всё остаётся в этом браузере: названия и даты лежат
// в его кэше, показывает их service worker. Токен и записи туда не попадают.
const storageKey = 'kinovecher-alerts'
const cacheName = 'kinovecher-alerts'
const syncTag = 'new-episodes'

type PeriodicSync = {
    register: (tag: string, options: { minInterval: number }) => Promise<void>
    unregister: (tag: string) => Promise<void>
    getTags: () => Promise<string[]>
}

function periodicSync(registration: ServiceWorkerRegistration | undefined): PeriodicSync | undefined {
    return (registration as { periodicSync?: PeriodicSync } | undefined)?.periodicSync
}

export function alertsSupported(): boolean {
    return 'Notification' in window && 'serviceWorker' in navigator && 'caches' in window
}

// Настройка привязана к аккаунту: другой человек в этом браузере включает её сам.
export function alertsOn(userId: string): boolean {
    try {
        return alertsSupported() && Notification.permission === 'granted' &&
            localStorage.getItem(storageKey) === userId
    } catch {
        return false
    }
}

export async function turnAlertsOn(userId: string): Promise<boolean> {
    if (await Notification.requestPermission() !== 'granted') return false
    localStorage.setItem(storageKey, userId)
    try {
        // Проверка при закрытом сайте. Работает только у установленного приложения в Chrome и Edge.
        await periodicSync(await navigator.serviceWorker.getRegistration())
            ?.register(syncTag, { minInterval: 12 * 60 * 60 * 1000 })
    } catch { /* останется показ при открытии сайта */ }
    return true
}

export async function turnAlertsOff(): Promise<void> {
    localStorage.removeItem(storageKey)
    await clearSchedule()
    await periodicSync(await navigator.serviceWorker.getRegistration())?.unregister(syncTag).catch(() => undefined)
}

export async function worksInBackground(): Promise<boolean> {
    try {
        const tags = await periodicSync(await navigator.serviceWorker.getRegistration())?.getTags()
        return tags?.includes(syncTag) ?? false
    } catch {
        return false
    }
}

export async function clearSchedule(): Promise<void> {
    if (!('caches' in window)) return
    const cache = await caches.open(cacheName)
    await cache.delete('/alerts/schedule')
}

// Отдаёт service worker список ближайших серий и просит показать то, что уже вышло.
export async function saveSchedule(cards: ReleaseCard[]): Promise<void> {
    const schedule = cards.map((card) => ({
        key: releaseKey(card),
        title: card.item.title,
        text: `${card.episode.season} сезон, ${card.episode.episode} серия`,
        date: card.episode.date,
        url: `/media/${card.item.id}`,
    }))
    const cache = await caches.open(cacheName)
    await cache.put('/alerts/schedule', Response.json(schedule))
    const registration = await navigator.serviceWorker.getRegistration()
    registration?.active?.postMessage('check-alerts')
}
