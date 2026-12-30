import { useState } from 'react'
import { Link } from 'react-router'
import { useReleases } from '../hooks/useReleases'
import { alertsOn, alertsSupported } from '../lib/alerts'
import { pickReleases, releaseKey, releaseWhen } from '../lib/releases'
import type { ReleaseCard } from '../lib/releases'
import { today } from '../lib/text'
import { useStore } from '../store/context'
import { Icon } from './Icon'
import { Poster } from './Poster'

const storageKey = 'kinovecher-hidden-releases'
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
    const { userId, items } = useStore()
    const releases = useReleases()
    const [hidden, setHidden] = useState(readHidden)
    const cards = pickReleases(items, releases, today(), hidden)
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
            <p className="hint">Даты премьер из TMDB. Перевод на русский может выйти позже.
                {alertsSupported() && !alertsOn(userId) && (
                    <> <Link to="/settings">Включить уведомления</Link></>
                )}
            </p>
        </section>
    )
}
