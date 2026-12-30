import { useEffect, useState } from 'react'
import type { Release } from '../lib/releases'
import { getReleases } from '../services/catalog'
import { useStore } from '../store/context'

const cacheMs = 30 * 60 * 1000
const refreshMs = 3 * 60 * 60 * 1000

// Ответ сервера помним полчаса. Одновременные запросы главной и уведомлений объединяем.
let cache: { key: string; at: number; data: Promise<Release[]> } | null = null

export function useReleases(): Release[] {
    const { userId, isDemo, items } = useStore()
    const [releases, setReleases] = useState<Release[]>([])
    const [round, setRound] = useState(0)
    const series = items
        .filter((item) => item.kind === 'series' && (item.status === 'watching' || item.status === 'watched'))
        .map((item) => item.id).sort().join()
    const key = isDemo || series === '' ? '' : `${userId}:${series}`

    useEffect(() => {
        const timer = setInterval(() => setRound((value) => value + 1), refreshMs)
        return () => clearInterval(timer)
    }, [])

    useEffect(() => {
        if (key === '') return
        let active = true
        if (cache?.key !== key || Date.now() - cache.at > cacheMs) {
            const data = getReleases()
            cache = { key, at: Date.now(), data }
            // Неудачный ответ не запоминаем. Главная работает и без напоминаний.
            data.catch(() => { if (cache?.data === data) cache = null })
        }
        cache.data.then((data) => { if (active) setReleases(data) }).catch(() => undefined)
        return () => { active = false }
    }, [key, round])

    return key === '' ? [] : releases
}
