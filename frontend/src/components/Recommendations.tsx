import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { useSlow } from '../hooks/useSlow'
import { errorText, kindLabels } from '../lib/text'
import { getCatalogDetails, getRecommendations, tmdbImage } from '../services/catalog'
import type { CatalogItem } from '../services/catalog'
import { useStore } from '../store/context'
import type { MediaItem } from '../types/media'
import { Icon } from './Icon'
import { Poster } from './Poster'
import { PosterArt } from './PosterArt'

// Постоянный блок «Похожие фильмы и сериалы» внизу страницы записи.
export function Recommendations({ item }: { item: MediaItem }) {
    const { isDemo, items, genres, create, notify } = useStore()
    const [recs, setRecs] = useState<CatalogItem[] | null>(isDemo ? [] : null)
    const [error, setError] = useState('')
    const [addingId, setAddingId] = useState<number | null>(null)
    const slow = useSlow(!isDemo && recs === null && !error)

    useEffect(() => {
        if (isDemo) return
        let active = true
        getRecommendations(item.id)
            .then((found) => { if (active) setRecs(found) })
            .catch((reason: unknown) => {
                if (active) setError(errorText(reason, 'Не удалось загрузить рекомендации.'))
            })
        return () => { active = false }
    }, [item.id, isDemo])

    // В демо-режиме показываем похожие записи из демо-каталога по общим жанрам.
    const demoSimilar = isDemo
        ? items.filter((other) => {
            if (other.id === item.id) return false
            const myGenres = new Set([item.genre, ...item.extraGenres])
            return myGenres.has(other.genre) || other.extraGenres.some((g) => myGenres.has(g))
        }).slice(0, 4)
        : []

    function alreadyInCatalog(choice: CatalogItem): boolean {
        const lower = choice.title.trim().toLowerCase()
        return items.some((entry) =>
            (entry.tmdbId !== null && entry.tmdbId === choice.id && entry.kind === choice.kind) ||
            (entry.title.trim().toLowerCase() === lower && entry.kind === choice.kind),
        )
    }

    async function addToPlanned(choice: CatalogItem) {
        if (addingId !== null) return
        setAddingId(choice.id)
        try {
            const details = await getCatalogDetails(choice.kind, choice.id)
            const fallbackGenre = genres[0]?.id ?? 'drama'
            const primary = details.genre ?? fallbackGenre
            const extraGenres = details.genres.filter((g) => g !== primary).slice(0, 5)
            await create({
                title: details.title.slice(0, 150),
                originalTitle: details.originalTitle.slice(0, 150),
                description: details.description,
                kind: details.kind,
                status: 'planned',
                year: details.year ?? new Date().getFullYear(),
                rating: null,
                genre: primary,
                extraGenres,
                favorite: false,
                note: `Похоже на «${item.title}»`,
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
            notify('success', 'Добавлено в планы', `«${details.title}»`)
        } catch (err: unknown) {
            notify('error', 'Не удалось добавить', errorText(err, 'Попробуйте позже.'))
        } finally {
            setAddingId(null)
        }
    }

    return (
        <section className="container section recs" aria-label="Похожие фильмы и сериалы">
            <div className="section-head">
                <h2>Похожие фильмы и сериалы</h2>
            </div>
            {isDemo ? (
                demoSimilar.length > 0 ? (
                    <div className="grid grid-4">
                        {demoSimilar.map((other) => (
                            <article key={other.id} className="rec-card">
                                <Link to={`/media/${other.id}`} className="media-card-link">
                                    <Poster item={other} />
                                    <h3>{other.title}</h3>
                                </Link>
                                <p className="meta">
                                    {[kindLabels[other.kind], other.year,
                                        other.tmdbRating ? `★ ${other.tmdbRating}` : null].filter(Boolean).join(' · ')}
                                </p>
                            </article>
                        ))}
                    </div>
                ) : (
                    <p className="hint">Рекомендации из кинобазы TMDB доступны после входа в аккаунт.</p>
                )
            ) : error ? (
                <p role="alert" className="hint">{error}</p>
            ) : recs === null ? (
                <>
                    <p role="status" className="hint" style={{ marginBottom: 14 }}>
                        {slow ? 'Сервер просыпается, это займёт около минуты…' : 'Подбираем похожие фильмы…'}
                    </p>
                    <div className="grid grid-4" aria-hidden="true">
                        {Array.from({ length: 4 }, (_, index) => <div key={index} className="skeleton" />)}
                    </div>
                </>
            ) : recs.length === 0 ? (
                <p className="hint">В кинобазе пока нет похожих рекомендаций для этой записи.</p>
            ) : (
                <div className="grid grid-4">
                    {recs.map((choice) => {
                        const exists = alreadyInCatalog(choice)
                        return (
                            <article key={`${choice.kind}-${choice.id}`} className="rec-card">
                                <div className="poster">
                                    {choice.poster
                                        ? <img src={tmdbImage(choice.poster, 'w500')} alt="" loading="lazy" />
                                        : <PosterArt title={choice.title} genre={item.genre} />}
                                </div>
                                <h3>{choice.title}</h3>
                                <p className="meta">
                                    {[kindLabels[choice.kind], choice.year,
                                        choice.tmdbRating ? `★ ${choice.tmdbRating}` : null].filter(Boolean).join(' · ')}
                                </p>
                                <button type="button"
                                    className={`button button-small ${exists ? 'button-ghost' : 'button-outline'}`}
                                    disabled={exists || addingId !== null}
                                    onClick={() => void addToPlanned(choice)}>
                                    {exists
                                        ? <><Icon name="check" size={16} /> Уже в каталоге</>
                                        : addingId === choice.id ? 'Добавляем…'
                                            : <><Icon name="plus" size={16} /> В планы</>}
                                </button>
                            </article>
                        )
                    })}
                </div>
            )}
        </section>
    )
}
