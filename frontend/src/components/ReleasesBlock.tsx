import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { pickReleases, releaseKey, releaseWhen } from '../lib/releases'
import type { Release, ReleaseCard } from '../lib/releases'
import { today } from '../lib/text'
import { getReleases } from '../services/catalog'
import { useStore } from '../store/context'
import { Icon } from './Icon'
import { Poster } from './Poster'

const storageKey = 'kinovecher-hidden-releases'
const cacheMs = 30 * 60 * 1000

// Ответ сервера помним полчаса, чтобы не спрашивать при каждом входе на главную.
let cache: { key: string; at: number; data: Release[] } | null = null

function readHidden(): string[] {
    try {
        const saved: unknown = JSON.parse(localStorage.getItem(storageKey) ?? '[]')
        return Array.isArray(saved) ? saved.filter((key) => typeof key === 'string') : []
    } catch {
        return []
    }
}

// «Новые серии» на главной: что вышло недавно и что выйдет скоро.
export function ReleasesBlock() {
    const { userId, isDemo, items } = useStore()
    const [releases, setReleases] = useState<Release[]>([])
    const [hidden, setHidden] = useState(readHidden)
    const series = items
        .filter((item) => item.kind === 'series' && (item.status === 'watching' || item.status === 'watched'))
        .map((item) => item.id).sort().join()
    const key = isDemo || series === '' ? '' : `${userId}:${series}`

    useEffect(() => {
        if (key === '') return
        let active = true
        const saved = cache?.key === key && Date.now() - cache.at < cacheMs ? cache.data : null
        // Напоминания — удобство: если сервер не ответил, главная работает и без них.
        ;(saved ? Promise.resolve(saved) : getReleases())
            .then((data) => {
                if (!saved) cache = { key, at: Date.now(), data }
                if (active) setReleases(data)
            })
            .catch(() => undefined)
        return () => { active = false }
    }, [key])

    const cards = key === '' ? [] : pickReleases(items, releases, today(), hidden)
    if (cards.length === 0) return null

    function hide(card: ReleaseCard) {
        const next = [...hidden, releaseKey(card)].slice(-200)
        setHidden(next)
        try { localStorage.setItem(storageKey, JSON.stringify(next)) } catch { /* ignore */ }
    }

    return (
        <section className="container section" aria-label="Новые серии">
            <h2>Новые серии</h2>
            <ul className="releases">
                {cards.slice(0, 6).map((card) => (
                    <li key={releaseKey(card)} className={card.days <= 0 ? 'release release-out' : 'release'}>
                        <Link to={`/media/${card.item.id}`}>
                            <span className="release-poster"><Poster item={card.item} /></span>
                            <span>
                                <b>{card.item.title}</b>
                                <span>{card.episode.season} сезон, {card.episode.episode} серия</span>
                                <span className="release-when">{releaseWhen(card.days, card.episode.date)}</span>
                            </span>
                        </Link>
                        <button type="button" className="button button-ghost button-small"
                            aria-label={`Скрыть напоминание «${card.item.title}»`} title="Скрыть"
                            onClick={() => hide(card)}>
                            <Icon name="close" size={16} />
                        </button>
                    </li>
                ))}
            </ul>
            <p className="hint">Даты премьер из TMDB. Перевод на русский может выйти позже.</p>
        </section>
    )
}
