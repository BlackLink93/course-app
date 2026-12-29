import { useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { Icon } from '../components/Icon'
import { MediaCard } from '../components/MediaCard'
import { plural, statusLabels } from '../lib/text'
import { useStore } from '../store/context'
import type { MediaItem, WatchStatus } from '../types/media'

const sorters: Record<string, { label: string; compare: (a: MediaItem, b: MediaItem) => number }> = {
    added: { label: 'Сначала новые', compare: (a, b) => b.createdAt.localeCompare(a.createdAt) },
    title: { label: 'По названию', compare: (a, b) => a.title.localeCompare(b.title, 'ru') },
    rating: { label: 'По моей оценке', compare: (a, b) => (b.rating ?? 0) - (a.rating ?? 0) },
    year: { label: 'По году выхода', compare: (a, b) => b.year - a.year },
    watched: { label: 'По дате просмотра', compare: (a, b) => (b.watchedOn ?? '').localeCompare(a.watchedOn ?? '') },
}

const statuses = Object.keys(statusLabels) as WatchStatus[]

// Рисуем карточки частями, чтобы большой каталог не тормозил.
const pageSize = 60

export function MediaPage() {
    const { items, genres } = useStore()
    // Фильтры лежат в адресе: их не сбрасывает F5 и кнопка «Назад».
    const [params, setParams] = useSearchParams()
    const [limit, setLimit] = useState(pageSize)

    const query = params.get('q') ?? ''
    const status = params.get('status')
    const kind = params.get('kind')
    const genre = params.get('genre')
    const favorite = params.get('favorite') === '1'
    const sort = params.get('sort') ?? 'added'

    function setParam(name: string, value: string) {
        setLimit(pageSize)
        setParams((current) => {
            const next = new URLSearchParams(current)
            if (value) next.set(name, value)
            else next.delete(name)
            return next
        }, { replace: true })
    }

    // «ё» и «е» при поиске считаем одной буквой.
    const normalize = (text: string) => text.toLowerCase().replaceAll('ё', 'е').trim()
    const search = normalize(query)
    const matching = items.filter((item) =>
        (search === '' || normalize(`${item.title} ${item.description} ${item.note}`).includes(search)) &&
        (!kind || item.kind === kind) &&
        (!genre || item.genre === genre) &&
        (!favorite || item.favorite))
    const visible = matching
        .filter((item) => !status || item.status === status)
        .sort((sorters[sort] ?? sorters.added).compare)
    const filtered = [...params.keys()].some((name) => name !== 'sort')

    return (
        <section className="container section">
            <div className="section-head">
                <h1>Мой каталог</h1>
                <Link to="/media/new" className="button"><Icon name="plus" /> Добавить</Link>
            </div>

            <div className="toolbar">
                <label className="search">
                    <Icon name="search" />
                    <span className="visually-hidden">Поиск</span>
                    <input type="search" value={query} placeholder="Название или слово из заметки"
                        onChange={(event) => setParam('q', event.target.value)} />
                </label>
                <select aria-label="Тип" value={kind ?? ''} onChange={(event) => setParam('kind', event.target.value)}>
                    <option value="">Фильмы и сериалы</option>
                    <option value="movie">Фильмы</option>
                    <option value="series">Сериалы</option>
                </select>
                <select aria-label="Жанр" value={genre ?? ''} onChange={(event) => setParam('genre', event.target.value)}>
                    <option value="">Все жанры</option>
                    {genres.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
                </select>
                <select aria-label="Порядок" value={sort} onChange={(event) => setParam('sort', event.target.value)}>
                    {Object.entries(sorters).map(([name, { label }]) => <option key={name} value={name}>{label}</option>)}
                </select>
            </div>

            <div className="chips" role="group" aria-label="Статус просмотра">
                <button type="button" aria-pressed={!status} onClick={() => setParam('status', '')}>
                    Все <span>{matching.length}</span>
                </button>
                {statuses.map((name) => (
                    <button key={name} type="button" aria-pressed={status === name}
                        onClick={() => setParam('status', name)}>
                        {statusLabels[name]} <span>{matching.filter((item) => item.status === name).length}</span>
                    </button>
                ))}
                <button type="button" aria-pressed={favorite} onClick={() => setParam('favorite', favorite ? '' : '1')}>
                    <Icon name="heart" size={16} /> Избранное
                </button>
                {filtered && (
                    <button type="button" className="link" onClick={() => setParams({}, { replace: true })}>
                        Сбросить всё
                    </button>
                )}
            </div>

            <p className="visually-hidden" role="status">
                Найдено: {plural(visible.length, 'запись', 'записи', 'записей')}
            </p>
            {visible.length > 0 ? (
                <div className="grid">
                    {visible.slice(0, limit).map((item) => <MediaCard key={item.id} item={item} />)}
                </div>
            ) : (
                <div className="empty">
                    <h2>{items.length === 0 ? 'Каталог пока пуст' : 'Ничего не нашлось'}</h2>
                    <p>{items.length === 0 ? 'Добавьте фильм, который давно хотели посмотреть.' : 'Попробуйте убрать часть фильтров.'}</p>
                </div>
            )}
            {visible.length > limit && (
                <button type="button" className="button button-outline more" onClick={() => setLimit(limit + pageSize)}>
                    Показать ещё
                </button>
            )}
        </section>
    )
}
