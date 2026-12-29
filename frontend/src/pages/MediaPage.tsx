import { useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { CollectionsDialog } from '../components/CollectionsDialog'
import { Icon } from '../components/Icon'
import { MediaCard } from '../components/MediaCard'
import { plural, statusLabels } from '../lib/text'
import { useStore } from '../store/context'
import type { MediaItem, WatchStatus } from '../types/media'

type SortKey = 'added' | 'title' | 'rating' | 'year' | 'watched'
type SortDir = 'asc' | 'desc'

const sorters: Record<SortKey, { label: string; defaultDir: SortDir; compare: (a: MediaItem, b: MediaItem) => number }> = {
    added: { label: 'По дате добавления', defaultDir: 'desc', compare: (a, b) => a.createdAt.localeCompare(b.createdAt) },
    title: { label: 'По названию', defaultDir: 'asc', compare: (a, b) => a.title.localeCompare(b.title, 'ru') },
    rating: { label: 'По моей оценке', defaultDir: 'desc', compare: (a, b) => (a.rating ?? -1) - (b.rating ?? -1) },
    year: { label: 'По году выхода', defaultDir: 'desc', compare: (a, b) => a.year - b.year },
    watched: { label: 'По дате просмотра', defaultDir: 'desc', compare: (a, b) => (a.watchedOn ?? '').localeCompare(b.watchedOn ?? '') },
}

const statuses = Object.keys(statusLabels) as WatchStatus[]

// Рисуем карточки частями, чтобы большой каталог не тормозил.
const pageSize = 60

export function MediaPage() {
    const { items, genres, collections } = useStore()
    // Фильтры лежат в адресе: их не сбрасывает F5 и кнопка «Назад».
    const [params, setParams] = useSearchParams()
    const [limit, setLimit] = useState(pageSize)
    const [showCollections, setShowCollections] = useState(false)

    const query = params.get('q') ?? ''
    const status = params.get('status')
    const kind = params.get('kind')
    const genre = params.get('genre')
    const collectionId = params.get('collection')
    const favorite = params.get('favorite') === '1'
    const sortParam = params.get('sort') as SortKey | null
    const sort: SortKey = sortParam && sortParam in sorters ? sortParam : 'added'
    const sorter = sorters[sort]
    const dirParam = params.get('dir')
    const dir: SortDir = dirParam === 'asc' || dirParam === 'desc' ? dirParam : sorter.defaultDir

    function setParam(name: string, value: string) {
        setLimit(pageSize)
        setParams((current) => {
            const next = new URLSearchParams(current)
            if (value) next.set(name, value)
            else next.delete(name)
            return next
        }, { replace: true })
    }

    function changeSort(nextSort: SortKey) {
        setLimit(pageSize)
        setParams((current) => {
            const next = new URLSearchParams(current)
            next.set('sort', nextSort)
            next.delete('dir')
            return next
        }, { replace: true })
    }

    function toggleDir() {
        setParam('dir', dir === 'asc' ? 'desc' : 'asc')
    }

    const activeCollection = collectionId
        ? collections.find((col) => col.id === collectionId) ?? null
        : null
    const collectionSet = activeCollection ? new Set(activeCollection.mediaIds) : null

    // «ё» и «е» при поиске считаем одной буквой.
    const normalize = (text: string) => text.toLowerCase().replaceAll('ё', 'е').trim()
    const search = normalize(query)
    const matching = items.filter((item) =>
        (search === '' || normalize(
            `${item.title} ${item.originalTitle} ${item.director} ${item.cast} ${item.description} ${item.note}`,
        ).includes(search)) &&
        (!kind || item.kind === kind) &&
        (!genre || item.genre === genre || item.extraGenres.includes(genre)) &&
        (!collectionSet || collectionSet.has(item.id)) &&
        (!favorite || item.favorite))

    const sign = dir === 'asc' ? 1 : -1
    const visible = matching
        .filter((item) => !status || item.status === status)
        .sort((a, b) => sign * sorter.compare(a, b))

    const filtered = [...params.keys()].some((name) => name !== 'sort' && name !== 'dir')

    return (
        <section className="container section">
            <div className="section-head">
                <h1>Мой каталог</h1>
                <div className="actions">
                    <button type="button" className="button button-outline" onClick={() => setShowCollections(true)}>
                        <Icon name="folder" size={18} /> Подборки{collections.length > 0 ? ` (${collections.length})` : ''}
                    </button>
                    <Link to="/media/new" className="button"><Icon name="plus" /> Добавить</Link>
                </div>
            </div>

            <div className="toolbar toolbar-wide">
                <label className="search">
                    <Icon name="search" />
                    <span className="visually-hidden">Поиск</span>
                    <input type="search" value={query} placeholder="Название, режиссёр, актёр или заметка"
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
                <select aria-label="Подборка" value={collectionId ?? ''}
                    onChange={(event) => setParam('collection', event.target.value)}>
                    <option value="">Все подборки</option>
                    {collections.map((col) => (
                        <option key={col.id} value={col.id}>{col.name} ({col.mediaIds.length})</option>
                    ))}
                </select>
                <div className="sort-group">
                    <select aria-label="Порядок" value={sort}
                        onChange={(event) => changeSort(event.target.value as SortKey)}>
                        {Object.entries(sorters).map(([name, { label }]) => <option key={name} value={name}>{label}</option>)}
                    </select>
                    <button type="button" className="button button-outline sort-dir"
                        aria-label={dir === 'asc' ? 'По возрастанию, переключить на убывание' : 'По убыванию, переключить на возрастание'}
                        title={dir === 'asc' ? 'По возрастанию' : 'По убыванию'}
                        onClick={toggleDir}>
                        <Icon name={dir === 'asc' ? 'arrowUp' : 'arrowDown'} size={18} />
                    </button>
                </div>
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
            {showCollections && <CollectionsDialog onClose={() => setShowCollections(false)} />}
        </section>
    )
}
