import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { CollectionsDialog } from '../components/CollectionsDialog'
import { ProgressActions } from '../components/ContinueCard'
import { Dialog } from '../components/Dialog'
import { FavoriteButton } from '../components/FavoriteButton'
import { Icon } from '../components/Icon'
import { LocalCinemaPlayer } from '../components/LocalCinemaPlayer'
import ExternalLinkButton from '../components/ExternalLinkButton';
import { Poster } from '../components/Poster'
import { Recommendations } from '../components/Recommendations'
import { TrailerPlayer } from '../components/TrailerPlayer'
import { WatchedDialog } from '../components/WatchedDialog'
import { WatchLink } from '../components/WatchLink'
import { WatchProviders } from '../components/WatchProviders'
import { errorText, formatDate, formatMinutes, getProgress, kindLabels, plural, statusLabels, today } from '../lib/text'
import { useStore } from '../store/context'
import { MissingMedia } from './MissingMedia'

export function MediaDetailsPage() {
    const { id } = useParams()
    const { items, genres, collections, update, remove, toggleCollectionItem, notify } = useStore()
    const navigate = useNavigate()
    const [dialog, setDialog] = useState<'none' | 'watched' | 'delete' | 'collections'>('none')
    // Храним id записи, для которой открыт плеер, чтобы при переходе на другой фильм он сам закрылся.
    const [trailerFor, setTrailerFor] = useState('')
    const [cinemaFor, setCinemaFor] = useState('')
    const [pending, setPending] = useState(false)
    const item = items.find((media) => media.id === id)

    // Чужая запись скрыта RLS и выглядит так же, как несуществующая.
    if (!item) return <MissingMedia />
    const media = item
    const progress = getProgress(media)
    const genreMap = new Map(genres.map((g) => [g.id, g.name]))
    const allGenreNames = [
        media.genreName,
        ...media.extraGenres.map((gid) => genreMap.get(gid) ?? gid),
    ]
    const cinemaOpen = cinemaFor === media.id
    const trailerOpen = trailerFor === media.id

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

    function drop() {
        void run(() => update(media.id, { status: 'dropped' }),
            () => notify('info', 'Перенесено в «Брошено»'))
    }

    function returnToPlanned() {
        void run(() => update(media.id, { status: 'planned' }),
            () => notify('success', 'Возвращено в планы'))
    }

    function logRewatch() {
        const nextCount = media.rewatchCount + 1
        void run(() => update(media.id, { rewatchCount: nextCount, watchedOn: today() }),
            () => notify('success', 'Пересмотр отмечен', `Всего пересмотров: ${nextCount}`))
    }

    function toggleCol(collectionId: string, include: boolean) {
        void run(() => toggleCollectionItem(collectionId, media.id, include))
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
                        <div className="details-badges">
                            <span className="badge">{statusLabels[media.status]}</span>
                            {media.tmdbRating !== null && (
                                <span className="badge badge-tmdb">TMDB ★ {media.tmdbRating.toLocaleString('ru-RU')}</span>
                            )}
                            {media.rewatchCount > 0 && (
                                <span className="badge badge-rewatch">
                                    Пересмотрено: {plural(media.rewatchCount, 'раз', 'раза', 'раз')}
                                </span>
                            )}
                        </div>
                        <div>
                            <h1>{media.title}</h1>
                            {media.originalTitle && media.originalTitle.toLowerCase() !== media.title.toLowerCase() && (
                                <p className="original-title">{media.originalTitle}</p>
                            )}
                        </div>
                        <p>
                            {[kindLabels[media.kind], media.year, allGenreNames.join(', '),
                            media.runtime && formatMinutes(media.runtime)].filter(Boolean).join(' · ')}
                        </p>
                        {(media.director || media.cast) && (
                            <p className="details-credits">
                                {media.director && <span><b>Режиссёр:</b> {media.director}</span>}
                                {media.cast && <span><b>В ролях:</b> {media.cast}</span>}
                            </p>
                        )}
                        {(media.status === 'watched' || (media.status === 'dropped' && media.rating !== null)) && (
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
                                <WatchLink item={media} className="button-light" />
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
                            {media.status === 'watching' && (
                                <button type="button" className="button button-glass" disabled={pending} onClick={drop}>
                                    Бросить
                                </button>
                            )}
                            {media.status === 'dropped' && (
                                <>
                                    <button type="button" className="button button-hot" disabled={pending} onClick={returnToPlanned}>
                                        Вернуть в планы
                                    </button>
                                    <button type="button" className="button button-glass" onClick={() => setDialog('watched')}>
                                        <Icon name="check" /> Досмотрел
                                    </button>
                                </>
                            )}
                            {media.status === 'watched' && (
                                <>
                                    <button type="button" className="button button-hot" onClick={() => setDialog('watched')}>
                                        <Icon name="star" /> {media.rating ? 'Изменить оценку' : 'Поставить оценку'}
                                    </button>
                                    <button type="button" className="button button-glass" disabled={pending} onClick={logRewatch}>
                                        <Icon name="repeat" size={18} /> Пересмотрел
                                    </button>
                                </>
                            )}
                            <button type="button" className="button button-glass" aria-pressed={cinemaOpen}
                                onClick={() => { setTrailerFor(''); setCinemaFor(cinemaOpen ? '' : media.id) }}>
                                <Icon name="video" size={18} /> {cinemaOpen ? 'Закрыть кинозал' : 'Кинозал'}
                            </button>
                            <button type="button" className="button button-glass" aria-pressed={trailerOpen}
                                onClick={() => { setCinemaFor(''); setTrailerFor(trailerOpen ? '' : media.id) }}>
                                <Icon name="film" /> {trailerOpen ? 'Закрыть трейлер' : 'Трейлер'}
                            </button>
                            {media.sourceId && (
                                <ExternalLinkButton
                                    sourceId={media.sourceId}
                                    targetSite="kinokino.win"
                                    buttonClass='btn-kinokino-view'

                                />
                            )}
                            <FavoriteButton item={media} />
                        </div>
                    </div>
                </div>
            </section>

            {cinemaOpen && (
                <LocalCinemaPlayer key={`cinema-${media.id}`} item={media} onClose={() => setCinemaFor('')} />
            )}

            {trailerOpen && (
                <TrailerPlayer key={`trailer-${media.id}`} item={media} onClose={() => setTrailerFor('')} />
            )}

            <section className="container section details-notes">
                {media.description && <div><h2>О чём</h2><p>{media.description}</p></div>}
                {media.note && <div><h2>Моя заметка</h2><p>{media.note}</p></div>}
                {!media.description && !media.note && (
                    <p className="hint">Здесь появятся описание и ваша заметка. Их можно добавить в редактировании.</p>
                )}

                <WatchProviders key={`providers-${media.id}`} item={media} />

                <div className="details-collections">
                    <h2>Подборки</h2>
                    <div className="chips" role="group" aria-label="Добавить в подборки">
                        {collections.map((col) => {
                            const included = col.mediaIds.includes(media.id)
                            return (
                                <button key={col.id} type="button" aria-pressed={included} disabled={pending}
                                    onClick={() => toggleCol(col.id, !included)}>
                                    <Icon name="folder" size={16} /> {col.name}
                                </button>
                            )
                        })}
                        <button type="button" className="link" onClick={() => setDialog('collections')}>
                            + Управление подборками
                        </button>
                    </div>
                </div>

                <div className="actions">
                    <Link to={`/media/${media.id}/edit`} className="button button-outline">Редактировать</Link>
                    {media.sourceId && (
                        <ExternalLinkButton
                            sourceId={media.sourceId}
                            targetSite="kinokino.win"
                            buttonClass="btn-kinokino-view"
                        />
                    )}
                    <button type="button" className="button button-ghost" onClick={() => setDialog('delete')}>Удалить</button>
                </div>
            </section>

            <Recommendations key={`recs-${media.id}`} item={media} />

            {dialog === 'watched' && <WatchedDialog item={media} onClose={() => setDialog('none')} />}
            {dialog === 'collections' && <CollectionsDialog onClose={() => setDialog('none')} />}
            {dialog === 'delete' && (
                <Dialog title={`Удалить «${media.title}»?`} onClose={() => setDialog('none')}>
                    <p>Запись, оценка, заметка и постер исчезнут навсегда.</p>
                    <div className="actions confirmation-actions">
                        {media.sourceId && (
                            <ExternalLinkButton
                                sourceId={media.sourceId}
                                targetSite="kinokino.win"
                                buttonClass="btn-kinokino-view"
                            />
                        )}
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
