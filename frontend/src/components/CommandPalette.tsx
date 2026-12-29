import { useState } from 'react'
import { useNavigate } from 'react-router'
import { useCatalogSearch } from '../hooks/useCatalogSearch'
import { errorText, kindLabels, statusLabels } from '../lib/text'
import { getCatalogDetails, tmdbImage } from '../services/catalog'
import type { CatalogItem } from '../services/catalog'
import { useStore } from '../store/context'
import { Dialog } from './Dialog'
import { Icon } from './Icon'
import { Poster } from './Poster'

// Быстрый поиск по Ctrl+K: мгновенный переход к своим записям + добавление из TMDB в 1 клик.
export function CommandPalette({ onClose }: { onClose: () => void }) {
    const { isDemo, items, genres, create, notify } = useStore()
    const navigate = useNavigate()
    const [query, setQuery] = useState('')
    const [addingId, setAddingId] = useState<number | null>(null)
    const { items: tmdbHits, searching } = useCatalogSearch(query, !isDemo)

    const normalize = (text: string) => text.toLowerCase().replaceAll('ё', 'е').trim()
    const q = normalize(query)
    const localHits = q === ''
        ? items.slice(0, 5)
        : items.filter((item) =>
            normalize(`${item.title} ${item.originalTitle} ${item.director} ${item.cast}`).includes(q),
        ).slice(0, 6)

    function openItem(id: string) {
        onClose()
        navigate(`/media/${id}`)
    }

    function alreadyInCatalog(choice: CatalogItem): boolean {
        const lower = choice.title.trim().toLowerCase()
        return items.some((entry) =>
            (entry.tmdbId !== null && entry.tmdbId === choice.id && entry.kind === choice.kind) ||
            (entry.title.trim().toLowerCase() === lower && entry.kind === choice.kind),
        )
    }

    async function quickAdd(choice: CatalogItem) {
        if (addingId !== null) return
        setAddingId(choice.id)
        try {
            const details = await getCatalogDetails(choice.kind, choice.id)
            const primary = details.genre ?? genres[0]?.id ?? 'drama'
            const created = await create({
                title: details.title.slice(0, 150),
                originalTitle: details.originalTitle.slice(0, 150),
                description: details.description,
                kind: details.kind,
                status: 'planned',
                year: details.year ?? new Date().getFullYear(),
                rating: null,
                genre: primary,
                extraGenres: details.genres.filter((g) => g !== primary).slice(0, 5),
                favorite: false,
                note: '',
                watchedOn: null,
                runtime: details.runtime,
                position: null,
                season: null,
                episode: null,
                seasonEpisodes: details.seasons[1] ?? null,
                watchUrl: null,
                tmdbPoster: details.poster,
                tmdbId: details.id,
                tmdbRating: details.tmdbRating,
                director: details.director,
                cast: details.cast,
                rewatchCount: 0,
            }, null)
            notify('success', 'Добавлено в планы', `«${created.title}»`)
        } catch (err: unknown) {
            notify('error', 'Не удалось добавить', errorText(err, 'Попробуйте позже.'))
        } finally {
            setAddingId(null)
        }
    }

    return (
        <Dialog title="Быстрый поиск" onClose={onClose}>
            <div className="palette">
                <label className="search">
                    <Icon name="search" />
                    <span className="visually-hidden">Поиск по каталогу и кинобазе</span>
                    <input type="search" autoFocus value={query}
                        placeholder="Название фильма, сериала или режиссёр…"
                        onChange={(event) => setQuery(event.target.value)}
                        onKeyDown={(event) => {
                            if (event.key === 'Enter' && localHits.length > 0) {
                                openItem(localHits[0].id)
                            }
                        }} />
                </label>

                <div className="palette-group">
                    <p className="palette-label">{q === '' ? 'Недавние в вашем каталоге' : `В вашем каталоге (${localHits.length})`}</p>
                    {localHits.length > 0 ? (
                        <ul className="palette-list">
                            {localHits.map((item) => (
                                <li key={item.id}>
                                    <button type="button" className="palette-item" onClick={() => openItem(item.id)}>
                                        <span className="palette-thumb"><Poster item={item} /></span>
                                        <span className="palette-info">
                                            <b>{item.title}</b>
                                            <span>
                                                {[kindLabels[item.kind], item.year, statusLabels[item.status],
                                                    item.rating ? `★ ${item.rating}` : null].filter(Boolean).join(' · ')}
                                            </span>
                                        </span>
                                    </button>
                                </li>
                            ))}
                        </ul>
                    ) : (
                        <p className="hint">В каталоге совпадений нет.</p>
                    )}
                </div>

                {!isDemo && q.length >= 2 && (
                    <div className="palette-group">
                        <p className="palette-label">Добавить из TMDB</p>
                        {tmdbHits.length > 0 ? (
                            <ul className="palette-list">
                                {tmdbHits.map((choice) => {
                                    const exists = alreadyInCatalog(choice)
                                    return (
                                        <li key={`${choice.kind}-${choice.id}`} className="palette-tmdb">
                                            <div className="palette-item-static">
                                                <span className="palette-thumb">
                                                    {choice.poster
                                                        ? <img src={tmdbImage(choice.poster, 'w92')} alt="" />
                                                        : <span className="no-poster"><Icon name="film" size={16} /></span>}
                                                </span>
                                                <span className="palette-info">
                                                    <b>{choice.title}</b>
                                                    <span>
                                                        {[kindLabels[choice.kind], choice.year,
                                                            choice.tmdbRating ? `★ ${choice.tmdbRating}` : null].filter(Boolean).join(' · ')}
                                                    </span>
                                                </span>
                                            </div>
                                            <button type="button"
                                                className={`button button-small ${exists ? 'button-ghost' : 'button-outline'}`}
                                                disabled={exists || addingId !== null}
                                                onClick={() => void quickAdd(choice)}>
                                                {exists ? 'Уже есть' : addingId === choice.id ? '…' : '+ В планы'}
                                            </button>
                                        </li>
                                    )
                                })}
                            </ul>
                        ) : (
                            <p className="hint">{searching ? 'Ищем в кинобазе TMDB…' : 'В кинобазе TMDB ничего не нашлось.'}</p>
                        )}
                    </div>
                )}

                <div className="palette-foot">
                    <span className="hint">Подсказка: <kbd>Ctrl+K</kbd> поиск · <kbd>N</kbd> новая запись · <kbd>Esc</kbd> закрыть</span>
                    <button type="button" className="button button-small button-ghost" onClick={onClose}>Закрыть</button>
                </div>
            </div>
        </Dialog>
    )
}
