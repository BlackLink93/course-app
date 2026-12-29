import { useState } from 'react'
import { Link } from 'react-router'
import { errorText, getProgress } from '../lib/text'
import { useStore } from '../store/context'
import type { MediaItem, MediaPatch } from '../types/media'
import { Icon } from './Icon'
import { Poster } from './Poster'
import { WatchedDialog } from './WatchedDialog'
import { WatchLink } from './WatchLink'

// Кнопки «где остановился»: для сериала — следующая серия, для фильма — досмотрел.
export function ProgressActions({ item }: { item: MediaItem }) {
    const { update, notify } = useStore()
    const [pending, setPending] = useState(false)
    const [finishing, setFinishing] = useState(false)

    const episode = item.episode ?? 0
    const seasonDone = item.kind === 'series' &&
        item.seasonEpisodes !== null && episode >= item.seasonEpisodes

    async function save(patch: MediaPatch, title: string) {
        setPending(true)
        try {
            const saved = await update(item.id, patch)
            notify('success', title, `«${saved.title}»: ${getProgress(saved).text}`)
        } catch (error: unknown) {
            notify('error', 'Не получилось', errorText(error, ''))
        } finally {
            setPending(false)
        }
    }

    return (
        <div className="progress-actions">
            <WatchLink url={item.watchUrl} className="button-small button-hot" />
            {item.kind === 'series' && !seasonDone && (
                <button type="button" className="button button-small" disabled={pending}
                    onClick={() => void save({ season: item.season ?? 1, episode: episode + 1 }, 'Серия отмечена')}>
                    <Icon name="plus" size={16} /> Серия
                </button>
            )}
            {seasonDone && (
                <button type="button" className="button button-small" disabled={pending}
                    onClick={() => void save({
                        season: (item.season ?? 1) + 1, episode: 0, seasonEpisodes: null,
                    }, 'Новый сезон')}>
                    Сезон {(item.season ?? 1) + 1}
                </button>
            )}
            <button type="button" className="button button-small button-outline" disabled={pending}
                onClick={() => setFinishing(true)}>
                <Icon name="check" size={16} /> Досмотрел
            </button>
            {finishing && <WatchedDialog item={item} onClose={() => setFinishing(false)} />}
        </div>
    )
}

export function ContinueCard({ item }: { item: MediaItem }) {
    const progress = getProgress(item)

    return (
        <article className="continue-card">
            <Link to={`/media/${item.id}`} className="media-card-link">
                <Poster item={item} />
                <div className="progress">
                    <span style={{ width: `${(progress.share ?? 0) * 100}%` }} />
                </div>
                <h3>{item.title}</h3>
            </Link>
            <p className="meta">{progress.text}</p>
            <ProgressActions item={item} />
        </article>
    )
}
