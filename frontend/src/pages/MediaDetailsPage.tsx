import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { ProgressActions } from '../components/ContinueCard'
import { Dialog } from '../components/Dialog'
import { FavoriteButton } from '../components/FavoriteButton'
import { Icon } from '../components/Icon'
import { Poster } from '../components/Poster'
import { TrailerPlayer } from '../components/TrailerPlayer'
import { WatchedDialog } from '../components/WatchedDialog'
import { WatchLink } from '../components/WatchLink'
import { errorText, formatDate, formatMinutes, getProgress, kindLabels, statusLabels } from '../lib/text'
import { useStore } from '../store/context'
import { MissingMedia } from './MissingMedia'

export function MediaDetailsPage() {
    const { id } = useParams()
    const { items, update, remove, notify } = useStore()
    const navigate = useNavigate()
    const [dialog, setDialog] = useState<'none' | 'watched' | 'delete'>('none')
    // Храним id, чтобы трейлер не остался открытым у другого фильма.
    const [trailerFor, setTrailerFor] = useState('')
    const [pending, setPending] = useState(false)
    const item = items.find((media) => media.id === id)

    // Чужая запись скрыта RLS и выглядит так же, как несуществующая.
    if (!item) return <MissingMedia />
    const media = item
    const progress = getProgress(media)

    async function run(action: () => Promise<unknown>, done?: () => void) {
        setPending(true)
        try {
            await action()
            done?.()
        } catch (error: unknown) {
            notify('error', 'Не получилось', errorText(error, ''))
        } finally {
            setPending(false)
        }
    }

    function start() {
        void run(() => update(media.id, {
            status: 'watching',
            ...(media.kind === 'series'
                ? { season: media.season ?? 1, episode: media.episode ?? 0 }
                : { position: media.position ?? 0 }),
        }), () => notify('success', 'Приятного просмотра'))
    }

    function confirmDelete() {
        void run(() => remove(media), () => {
            notify('success', 'Запись удалена', `«${media.title}»`)
            navigate('/media', { replace: true })
        })
    }

    return (
        <>
            <section className="hero">
                <div className="container details">
                    <div className="details-poster"><Poster item={media} eager /></div>
                    <div className="details-text">
                        <span className="badge">{statusLabels[media.status]}</span>
                        <h1>{media.title}</h1>
                        <p>
                            {[kindLabels[media.kind], media.year, media.genreName,
                                media.runtime && formatMinutes(media.runtime)].filter(Boolean).join(' · ')}
                        </p>
                        {media.status === 'watched' && (
                            <p className="big-rating">
                                {media.rating ? <><b>{media.rating}</b> из 10</> : 'Без оценки'}
                                {media.watchedOn && <span>Просмотрено {formatDate(media.watchedOn)}</span>}
                            </p>
                        )}
                        {media.status === 'watching' && (
                            <div className="details-progress">
                                <p>{progress.text}</p>
                                {progress.share !== null && (
                                    <div className="progress"><span style={{ width: `${progress.share * 100}%` }} /></div>
                                )}
                                <ProgressActions item={media} />
                            </div>
                        )}
                        <div className="actions">
                            {media.status !== 'watching' && (
                                <WatchLink url={media.watchUrl} className="button-light" />
                            )}
                            {media.status === 'planned' && (
                                <>
                                    <button type="button" className="button button-hot" disabled={pending} onClick={start}>
                                        Начать смотреть
                                    </button>
                                    <button type="button" className="button button-glass" onClick={() => setDialog('watched')}>
                                        <Icon name="check" /> Уже посмотрел
                                    </button>
                                </>
                            )}
                            {media.status === 'watched' && (
                                <button type="button" className="button button-hot" onClick={() => setDialog('watched')}>
                                    <Icon name="star" /> {media.rating ? 'Изменить оценку' : 'Поставить оценку'}
                                </button>
                            )}
                            {trailerFor !== media.id && (
                                <button type="button" className="button button-glass" onClick={() => setTrailerFor(media.id)}>
                                    <Icon name="film" /> Трейлер
                                </button>
                            )}
                            <FavoriteButton item={media} />
                        </div>
                    </div>
                </div>
            </section>

            {trailerFor === media.id && (
                <TrailerPlayer key={media.id} item={media} onClose={() => setTrailerFor('')} />
            )}

            <section className="container section details-notes">
                {media.description && <div><h2>О чём</h2><p>{media.description}</p></div>}
                {media.note && <div><h2>Моя заметка</h2><p>{media.note}</p></div>}
                {!media.description && !media.note && (
                    <p className="hint">Здесь появятся описание и ваша заметка. Их можно добавить в редактировании.</p>
                )}
                <div className="actions">
                    <Link to={`/media/${media.id}/edit`} className="button button-outline">Редактировать</Link>
                    <button type="button" className="button button-ghost" onClick={() => setDialog('delete')}>Удалить</button>
                </div>
            </section>

            {dialog === 'watched' && <WatchedDialog item={media} onClose={() => setDialog('none')} />}
            {dialog === 'delete' && (
                <Dialog title={`Удалить «${media.title}»?`} onClose={() => setDialog('none')}>
                    <p>Запись, оценка, заметка и постер исчезнут навсегда.</p>
                    <div className="actions">
                        <button type="button" className="button button-danger" disabled={pending} onClick={confirmDelete}>
                            {pending ? 'Удаляем…' : 'Удалить'}
                        </button>
                        <button type="button" className="button button-ghost" onClick={() => setDialog('none')}>Оставить</button>
                    </div>
                </Dialog>
            )}
        </>
    )
}
