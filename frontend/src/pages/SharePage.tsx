import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router'
import { PosterArt } from '../components/PosterArt'
import { errorText, formatMinutes, kindLabels, plural, statusLabels } from '../lib/text'
import { tmdbImage } from '../services/catalog'
import { getSharedCollection } from '../services/collections'
import type { SharedCollection } from '../types/media'

type LoadState =
    | { status: 'loading' }
    | { status: 'not_found' }
    | { status: 'error'; message: string }
    | { status: 'success'; data: SharedCollection }

export function SharePage() {
    const { token } = useParams()
    const [state, setState] = useState<LoadState>(() => (token ? { status: 'loading' } : { status: 'not_found' }))

    useEffect(() => {
        if (!token) return
        let active = true
        getSharedCollection(token)
            .then((data) => {
                if (!active) return
                setState(data ? { status: 'success', data } : { status: 'not_found' })
            })
            .catch((err: unknown) => {
                if (active) setState({ status: 'error', message: errorText(err, 'Не удалось загрузить подборку.') })
            })
        return () => { active = false }
    }, [token])

    return (
        <div className="app">
            <header className="header">
                <div className="container header-inner">
                    <Link to="/" className="logo">КиноВечер</Link>
                    <div style={{ flex: 1 }} />
                    <Link to="/auth" className="button button-small">Открыть свой каталог</Link>
                </div>
            </header>
            <main id="main">
                {state.status === 'loading' && (
                    <p role="status" className="empty container">Загружаем подборку…</p>
                )}
                {state.status === 'not_found' && (
                    <div className="empty container">
                        <h1>Подборка не найдена</h1>
                        <p>Возможно, владелец закрыл общий доступ или ссылка устарела.</p>
                        <Link to="/auth" className="button">Перейти в КиноВечер</Link>
                    </div>
                )}
                {state.status === 'error' && (
                    <div className="empty container">
                        <h1>Не удалось открыть подборку</h1>
                        <p role="alert">{state.message}</p>
                        <Link to="/auth" className="button">На главную</Link>
                    </div>
                )}
                {state.status === 'success' && (
                    <>
                        <section className="hero">
                            <div className="container share-hero">
                                <span className="badge">Публичная подборка</span>
                                <h1>{state.data.name}</h1>
                                {state.data.description && <p>{state.data.description}</p>}
                                <p className="hint">
                                    {plural(state.data.items.length, 'фильм и сериал', 'фильма и сериала', 'фильмов и сериалов')}
                                </p>
                            </div>
                        </section>
                        <section className="container section">
                            {state.data.items.length === 0 ? (
                                <div className="empty">
                                    <h2>В подборке пока пусто</h2>
                                </div>
                            ) : (
                                <div className="grid">
                                    {state.data.items.map((item) => (
                                        <article key={item.id} className="media-card share-card">
                                            <div className="poster">
                                                {item.tmdbPoster
                                                    ? <img src={tmdbImage(item.tmdbPoster, 'w500')} alt="" loading="lazy" />
                                                    : <PosterArt title={item.title} genre={item.genre} />}
                                            </div>
                                            <span className={`badge badge-${item.status}`}>
                                                {item.rating ? `★ ${item.rating}` : statusLabels[item.status]}
                                            </span>
                                            <h3>{item.title}</h3>
                                            <p className="meta">
                                                {[kindLabels[item.kind], item.year, item.genreName,
                                                    item.runtime && formatMinutes(item.runtime)].filter(Boolean).join(' · ')}
                                            </p>
                                            {item.tmdbRating !== null && (
                                                <p className="hint">TMDB ★ {item.tmdbRating.toLocaleString('ru-RU')}</p>
                                            )}
                                            {item.note && <p className="share-note">{item.note}</p>}
                                        </article>
                                    ))}
                                </div>
                            )}
                        </section>
                    </>
                )}
            </main>
            <footer className="footer">
                <div className="container">
                    <p className="logo">КиноВечер</p>
                    <p>Личный каталог фильмов и сериалов. Ведите свой список и делитесь подборками с друзьями.</p>
                </div>
            </footer>
        </div>
    )
}
