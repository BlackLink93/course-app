import { useState } from 'react'
import { Link } from 'react-router'
import { ContinueCard } from '../components/ContinueCard'
import { Icon } from '../components/Icon'
import type { IconName } from '../components/Icon'
import { MediaCard } from '../components/MediaCard'
import { Poster } from '../components/Poster'
import { WatchLink } from '../components/WatchLink'
import { formatMinutes, kindLabels, plural } from '../lib/text'
import { useStore } from '../store/context'
import type { MediaItem } from '../types/media'

// Тёмный слайдер из макета: афиша того, что ждёт просмотра.
function Billboard({ items }: { items: MediaItem[] }) {
    const [index, setIndex] = useState(0)
    const current = items[index % items.length]
    const next = items[(index + 1) % items.length]
    const move = (step: number) => setIndex((index + step + items.length) % items.length)

    return (
        <div className="billboard">
            <div className="billboard-stage">
                {items.length > 1 && (
                    <div className="billboard-next" key={`${next.id}-next`}><Poster item={next} eager /></div>
                )}
                <Link to={`/media/${current.id}`} className="billboard-poster" key={current.id}
                    aria-label={`Открыть «${current.title}»`}>
                    <Poster item={current} eager />
                </Link>
            </div>
            <div className="billboard-text">
                <span className="badge">В планах</span>
                <h2>{current.title}</h2>
                <p>
                    {[kindLabels[current.kind], current.year, current.genreName,
                        current.runtime && formatMinutes(current.runtime)].filter(Boolean).join(' · ')}
                </p>
                <div className="billboard-controls">
                    <WatchLink url={current.watchUrl} className="button-hot" />
                    <Link to={`/media/${current.id}`} className="button button-light">Подробнее</Link>
                    {items.length > 1 && (
                        <>
                            <button type="button" className="round" aria-label="Предыдущий" onClick={() => move(-1)}>
                                <Icon name="left" />
                            </button>
                            <button type="button" className="round" aria-label="Следующий" onClick={() => move(1)}>
                                <Icon name="right" />
                            </button>
                        </>
                    )}
                </div>
            </div>
        </div>
    )
}

export function HomePage() {
    const { items } = useStore()
    const planned = items.filter((item) => item.status === 'planned')
    const watching = items
        .filter((item) => item.status === 'watching')
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
    const watchedCount = items.filter((item) => item.status === 'watched').length

    const sections: { icon: IconName; name: string; link: string; count: number }[] = [
        { icon: 'film', name: 'Фильмы', link: '/media?kind=movie', count: items.filter((item) => item.kind === 'movie').length },
        { icon: 'series', name: 'Сериалы', link: '/media?kind=series', count: items.filter((item) => item.kind === 'series').length },
        { icon: 'cartoon', name: 'Мультфильмы', link: '/media?genre=animation', count: items.filter((item) => item.genre === 'animation' || item.extraGenres.includes('animation')).length },
        { icon: 'heart', name: 'Избранное', link: '/media?favorite=1', count: items.filter((item) => item.favorite).length },
    ]

    return (
        <>
            <section className="hero">
                <div className="container hero-inner">
                    <div className="hero-text">
                        <h1>Что смотрим вечером?</h1>
                        <p>
                            {items.length === 0
                                ? 'Здесь будет ваша личная афиша. Добавьте первый фильм или сериал.'
                                : `В планах ${planned.length}, начато ${watching.length}, просмотрено ${watchedCount}. Не можете выбрать — доверьтесь случаю.`}
                        </p>
                        <div className="actions">
                            {planned.length > 0 && (
                                <Link to="/tonight" className="button button-hot"><Icon name="dice" /> Выбрать за меня</Link>
                            )}
                            <Link to="/media/new" className={planned.length > 0 ? 'button button-glass' : 'button button-hot'}>
                                <Icon name="plus" /> Добавить
                            </Link>
                        </div>
                    </div>
                    {planned.length > 0 && <Billboard items={planned.slice(0, 8)} />}
                </div>
            </section>

            {watching.length > 0 && (
                <section className="container section">
                    <div className="section-head">
                        <h2>Продолжить просмотр</h2>
                        {watching.length > 4 && <Link to="/media?status=watching">Все {watching.length}</Link>}
                    </div>
                    <div className="grid grid-4">
                        {watching.slice(0, 4).map((item) => <ContinueCard key={item.id} item={item} />)}
                    </div>
                </section>
            )}

            <section className="container section">
                <h2>Разделы каталога</h2>
                <div className="tiles">
                    {sections.map((section) => (
                        <Link key={section.name} to={section.link} className="tile">
                            <Icon name={section.icon} size={30} />
                            <span><b>{section.name}</b>{plural(section.count, 'запись', 'записи', 'записей')}</span>
                        </Link>
                    ))}
                </div>
            </section>

            {items.length > 0 && (
                <section className="container section">
                    <div className="section-head">
                        <h2>Недавно добавленные</h2>
                        <Link to="/media">Весь каталог</Link>
                    </div>
                    <div className="grid grid-recent">
                        {items.slice(0, 5).map((item) => <MediaCard key={item.id} item={item} />)}
                    </div>
                </section>
            )}
        </>
    )
}
