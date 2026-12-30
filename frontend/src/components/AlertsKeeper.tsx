import { useEffect } from 'react'
import { useReleases } from '../hooks/useReleases'
import { alertsOn, clearSchedule, saveSchedule } from '../lib/alerts'
import { pickReleases } from '../lib/releases'
import { today } from '../lib/text'
import { useStore } from '../store/context'

// Держит список ближайших серий для уведомлений свежим. После выхода из аккаунта стирает его.
export function AlertsKeeper() {
    const { userId, isDemo, items } = useStore()
    const releases = useReleases()

    useEffect(() => {
        if (isDemo || releases.length === 0 || !alertsOn(userId)) return
        void saveSchedule(pickReleases(items, releases, today(), [])).catch(() => undefined)
    }, [userId, isDemo, items, releases])

    useEffect(() => () => { void clearSchedule().catch(() => undefined) }, [])

    return null
}
