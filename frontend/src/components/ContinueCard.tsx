import { useState } from 'react'
import type { FormEvent } from 'react'
import { Link } from 'react-router'
import { errorText, formatMinutes, getProgress } from '../lib/text'
import { getCatalogDetails } from '../services/catalog'
import { useStore } from '../store/context'
import type { MediaItem, MediaPatch } from '../types/media'
import { Dialog } from './Dialog'
import { Icon } from './Icon'
import { Poster } from './Poster'
import { WatchedDialog } from './WatchedDialog'
import { WatchLink } from './WatchLink'

function PositionDialog({ item, onClose }: { item: MediaItem; onClose: () => void }) {
    const { update, notify } = useStore()
    const [minutes, setMinutes] = useState(String(item.position ?? 0))
    const [error, setError] = useState('')
    const [pending, setPending] = useState(false)

    async function handleSubmit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault()
        if (pending) return
        const value = minutes === '' ? 0 : Number(minutes)
        if (!Number.isInteger(value) || value < 0 || value > 1000) {
            return setError('Укажите целое число от 0 до 1000.')
        }
        if (item.runtime !== null && value > item.runtime) {
            return setError(`Не больше длительности фильма (${item.runtime} мин).`)
        }
        setPending(true)
        setError('')
        try {
            const saved = await update(item.id, { position: value })
            notify('success', 'Позиция сохранена', `«${saved.title}»: ${getProgress(saved).text}`)
            onClose()
        } catch (err: unknown) {
            setError(errorText(err, 'Не удалось сохранить.'))
            setPending(false)
        }
    }

    return (
        <Dialog title={`Где остановились в «${item.title}»?`} onClose={onClose}>
            <form onSubmit={(event) => void handleSubmit(event)} noValidate>
                <label className="field">
                    Минута остановки {item.runtime ? `(из ${formatMinutes(item.runtime)})` : ''}
                    <input inputMode="numeric" autoFocus value={minutes} placeholder="45"
                        onChange={(event) => setMinutes(event.target.value.replace(/\D/g, '').slice(0, 4))} />
                </label>
                {error && <p role="alert" className="field-error">{error}</p>}
                <div className="actions" style={{ marginTop: 14 }}>
                    <button type="submit" className="button" disabled={pending}>
                        {pending ? 'Сохраняем…' : 'Сохранить'}
                    </button>
                    <button type="button" className="button button-ghost" onClick={onClose}>Отмена</button>
                </div>
            </form>
        </Dialog>
    )
}

// Кнопки «где остановился»: для сериала — следующая серия/сезон, для фильма — минуты и «Досмотрел».
export function ProgressActions({ item, withLink = false }: { item: MediaItem; withLink?: boolean }) {
    const { isDemo, update, notify } = useStore()
    const [pending, setPending] = useState(false)
    const [finishing, setFinishing] = useState(false)
    const [editingPos, setEditingPos] = useState(false)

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

    async function nextSeason() {
        const next = (item.season ?? 1) + 1
        setPending(true)
        try {
            let episodesCount: number | null = null
            if (item.tmdbId && !isDemo) {
                const details = await getCatalogDetails('series', item.tmdbId).catch(() => null)
                if (details?.seasons[next]) episodesCount = details.seasons[next]
            }
            const saved = await update(item.id, {
                season: next,
                episode: 0,
                seasonEpisodes: episodesCount,
            })
            notify('success', 'Новый сезон', `«${saved.title}»: ${getProgress(saved).text}`)
        } catch (error: unknown) {
            notify('error', 'Не получилось', errorText(error, ''))
        } finally {
            setPending(false)
        }
    }

    function addMinutes(delta: number) {
        const current = item.position ?? 0
        const max = item.runtime ?? 1000
        const next = Math.min(current + delta, max)
        void save({ position: next }, 'Позиция обновлена')
    }

    return (
        <div className="progress-actions">
            {withLink && <WatchLink item={item} className="button-small button-hot" />}
            {item.kind === 'series' && !seasonDone && (
                <button type="button" className="button button-small" disabled={pending}
                    onClick={() => void save({ season: item.season ?? 1, episode: episode + 1 }, 'Серия отмечена')}>
                    <Icon name="plus" size={16} /> Серия
                </button>
            )}
            {seasonDone && (
                <button type="button" className="button button-small" disabled={pending}
                    onClick={() => void nextSeason()}>
                    Сезон {(item.season ?? 1) + 1}
                </button>
            )}
            {item.kind === 'movie' && (
                <>
                    <button type="button" className="button button-small" disabled={pending || (item.runtime !== null && (item.position ?? 0) >= item.runtime)}
                        onClick={() => addMinutes(15)}>
                        +15 мин
                    </button>
                    <button type="button" className="button button-small button-outline" disabled={pending}
                        onClick={() => setEditingPos(true)}>
                        <Icon name="clock" size={16} /> Минута
                    </button>
                </>
            )}
            <button type="button" className="button button-small button-outline" disabled={pending}
                onClick={() => setFinishing(true)}>
                <Icon name="check" size={16} /> Досмотрел
            </button>
            {finishing && <WatchedDialog item={item} onClose={() => setFinishing(false)} />}
            {editingPos && <PositionDialog item={item} onClose={() => setEditingPos(false)} />}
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
            <ProgressActions item={item} withLink />
        </article>
    )
}
