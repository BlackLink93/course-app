import { useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { CollectionsDialog } from '../components/CollectionsDialog'
import { Dialog } from '../components/Dialog'
import { Icon } from '../components/Icon'
import { MediaCard } from '../components/MediaCard'
import { errorText, formatDate, kindLabels, plural, statusLabels, today } from '../lib/text'
import { useStore } from '../store/context'
import type { MediaItem, WatchStatus } from '../types/media'

type SortKey = 'added' | 'title' | 'rating' | 'year' | 'watched'
type SortDir = 'asc' | 'desc'
type ViewMode = 'grid' | 'table'

const sorters: Record<SortKey, { label: string; defaultDir: SortDir; compare: (a: MediaItem, b: MediaItem) => number }> = {
    added: { label: 'По добавлению', defaultDir: 'desc', compare: (a, b) => a.createdAt.localeCompare(b.createdAt) },
    title: { label: 'По названию', defaultDir: 'asc', compare: (a, b) => a.title.localeCompare(b.title, 'ru') },
    rating: { label: 'По оценке', defaultDir: 'desc', compare: (a, b) => (a.rating ?? -1) - (b.rating ?? -1) },
    year: { label: 'По году', defaultDir: 'desc', compare: (a, b) => a.year - b.year },
    watched: { label: 'По просмотру', defaultDir: 'desc', compare: (a, b) => (a.watchedOn ?? '').localeCompare(b.watchedOn ?? '') },
}

const statuses = Object.keys(statusLabels) as WatchStatus[]

// Рисуем карточки частями, чтобы большой каталог не тормозил.
const pageSize = 60

export function MediaPage() {
    const { items, genres, collections, update, remove, toggleCollectionItem, notify } = useStore()
    // Фильтры лежат в адресе: их не сбрасывает F5 и кнопка «Назад».
    const [params, setParams] = useSearchParams()
    const [limit, setLimit] = useState(pageSize)
    const [showCollections, setShowCollections] = useState(false)
    const [showFilters, setShowFilters] = useState(false)
    const [selecting, setSelecting] = useState(false)
    const [selectedIds, setSelectedIds] = useState<string[]>([])
    const [batchPending, setBatchPending] = useState(false)
    const [confirmBatchDelete, setConfirmBatchDelete] = useState(false)

    const query = params.get('q') ?? ''
    const status = params.get('status')
    const kind = params.get('kind')
    const genre = params.get('genre')
    const collectionId = params.get('collection')
    const favorite = params.get('favorite') === '1'
    const view: ViewMode = params.get('view') === 'table' ? 'table' : 'grid'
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

    // На телефоне фильтры свёрнуты: число на кнопке подсказывает, что они включены.
    const activeFilters = [kind, genre, collectionId, params.get('sort') ?? dirParam].filter(Boolean).length
    const filtered = [...params.keys()].some((name) => name !== 'sort' && name !== 'dir' && name !== 'view')
    const selectedSet = new Set(selectedIds)
    const visibleSelectedCount = visible.filter((item) => selectedSet.has(item.id)).length

    function toggleSelect(id: string) {
        setSelectedIds((current) =>
            current.includes(id) ? current.filter((x) => x !== id) : [...current, id],
        )
    }

    function selectAllVisible() {
        const ids = visible.map((item) => item.id)
        setSelectedIds(visibleSelectedCount === ids.length ? [] : ids)
    }

    function exitSelection() {
        setSelecting(false)
        setSelectedIds([])
    }

    async function batchStatus(nextStatus: WatchStatus) {
        if (batchPending || selectedIds.length === 0) return
        setBatchPending(true)
        try {
            await Promise.all(selectedIds.map((id) => {
                const entry = items.find((i) => i.id === id)
                const patch = nextStatus === 'watched' && !entry?.watchedOn
                    ? { status: nextStatus, watchedOn: today() }
                    : { status: nextStatus }
                return update(id, patch)
            }))
            notify('success', `Статус обновлён (${selectedIds.length})`, statusLabels[nextStatus])
            exitSelection()
        } catch (err: unknown) {
            notify('error', 'Часть записей не обновилась', errorText(err, ''))
        } finally {
            setBatchPending(false)
        }
    }

    async function batchAddToCollection(targetCollectionId: string) {
        if (!targetCollectionId || batchPending || selectedIds.length === 0) return
        setBatchPending(true)
        try {
            await Promise.all(selectedIds.map((id) => toggleCollectionItem(targetCollectionId, id, true)))
            const colName = collections.find((c) => c.id === targetCollectionId)?.name ?? 'Подборка'
            notify('success', `Добавлено в «${colName}»`, plural(selectedIds.length, 'запись', 'записи', 'записей'))
            exitSelection()
        } catch (err: unknown) {
            notify('error', 'Не удалось добавить в подборку', errorText(err, ''))
        } finally {
            setBatchPending(false)
        }
    }

    async function batchDelete() {
        if (batchPending || selectedIds.length === 0) return
        setBatchPending(true)
        try {
            const toRemove = items.filter((item) => selectedSet.has(item.id))
            await Promise.all(toRemove.map((item) => remove(item)))
            notify('success', `Удалено: ${toRemove.length}`)
            setConfirmBatchDelete(false)
            exitSelection()
        } catch (err: unknown) {
            notify('error', 'Не удалось удалить часть записей', errorText(err, ''))
        } finally {
            setBatchPending(false)
        }
    }

    return (
        <section className="container section">
            <div className="section-head">
                <h1>Мой каталог</h1>
                <div className="actions">
                    <div className="segmented" role="group" aria-label="Вид списка">
                        <button type="button" aria-pressed={view === 'grid'} title="Сетка постеров"
                            onClick={() => setParam('view', '')}>
                            <Icon name="grid" size={16} /> Сетка
                        </button>
                        <button type="button" aria-pressed={view === 'table'} title="Таблица"
                            onClick={() => setParam('view', 'table')}>
                            <Icon name="list" size={16} /> Таблица
                        </button>
                    </div>
                    {items.length > 0 && (
                        <button type="button"
                            className={`button button-small ${selecting ? 'button-hot' : 'button-outline'}`}
                            onClick={() => selecting ? exitSelection() : setSelecting(true)}>
                            {selecting ? 'Готово' : 'Выбрать'}
                        </button>
                    )}
                    <button type="button" className="button button-small button-outline" onClick={() => setShowCollections(true)}>
                        <Icon name="folder" size={18} /> Подборки{collections.length > 0 ? ` (${collections.length})` : ''}
                    </button>
                    <Link to="/media/new" className="button button-small"><Icon name="plus" /> Добавить</Link>
                </div>
            </div>

            {selecting && (
                <div className="batch-bar" role="region" aria-label="Массовые действия">
                    <button type="button" className="button button-small button-outline" onClick={selectAllVisible}>
                        {visibleSelectedCount === visible.length && visible.length > 0 ? 'Снять все' : `Выбрать все (${visible.length})`}
                    </button>
                    <span className="hint">Выбрано: {selectedIds.length}</span>
                    <select aria-label="Изменить статус выбранных" defaultValue="" disabled={batchPending || selectedIds.length === 0}
                        onChange={(event) => {
                            const val = event.target.value as WatchStatus | ''
                            event.target.value = ''
                            if (val) void batchStatus(val)
                        }}>
                        <option value="">Сменить статус…</option>
                        {statuses.map((s) => <option key={s} value={s}>{statusLabels[s]}</option>)}
                    </select>
                    {collections.length > 0 && (
                        <select aria-label="Добавить выбранные в подборку" defaultValue="" disabled={batchPending || selectedIds.length === 0}
                            onChange={(event) => {
                                const val = event.target.value
                                event.target.value = ''
                                if (val) void batchAddToCollection(val)
                            }}>
                            <option value="">В подборку…</option>
                            {collections.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                        </select>
                    )}
                    <button type="button" className="button button-small button-danger"
                        disabled={batchPending || selectedIds.length === 0}
                        onClick={() => setConfirmBatchDelete(true)}>
                        <Icon name="trash" size={16} /> Удалить
                    </button>
                </div>
            )}

            <div className={`toolbar toolbar-wide ${showFilters ? 'filters-open' : ''}`}>
                <label className="search">
                    <Icon name="search" />
                    <span className="visually-hidden">Поиск</span>
                    <input type="search" value={query} placeholder="Название, актёр, заметка"
                        onChange={(event) => setParam('q', event.target.value)} />
                </label>
                <button type="button" className="button button-outline filters-toggle" aria-expanded={showFilters}
                    onClick={() => setShowFilters((value) => !value)}>
                    <Icon name="filter" size={18} /> Фильтры{activeFilters > 0 ? ` (${activeFilters})` : ''}
                </button>
                <select aria-label="Тип" value={kind ?? ''} onChange={(event) => setParam('kind', event.target.value)}>
                    <option value="">Любой тип</option>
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
                view === 'table' ? (
                    <div className="table-wrap">
                        <table className="media-table">
                            <thead>
                                <tr>
                                    {selecting && <th scope="col" className="col-check" aria-label="Выбор" />}
                                    <th scope="col">Название</th>
                                    <th scope="col">Тип и год</th>
                                    <th scope="col">Жанр</th>
                                    <th scope="col">Статус</th>
                                    <th scope="col">Оценка</th>
                                    <th scope="col">TMDB</th>
                                    <th scope="col">Дата</th>
                                </tr>
                            </thead>
                            <tbody>
                                {visible.slice(0, limit).map((item) => (
                                    <tr key={item.id} className={selectedSet.has(item.id) ? 'row-selected' : ''}>
                                        {selecting && (
                                            <td className="col-check">
                                                <input type="checkbox" aria-label={`Выбрать «${item.title}»`}
                                                    checked={selectedSet.has(item.id)}
                                                    onChange={() => toggleSelect(item.id)} />
                                            </td>
                                        )}
                                        <td>
                                            <Link to={`/media/${item.id}`} className="table-title">{item.title}</Link>
                                            {item.originalTitle && item.originalTitle.toLowerCase() !== item.title.toLowerCase() && (
                                                <span className="table-sub">{item.originalTitle}</span>
                                            )}
                                        </td>
                                        <td>{kindLabels[item.kind]} · {item.year}</td>
                                        <td>{item.genreName}</td>
                                        <td><span className={`badge badge-${item.status}`}>{statusLabels[item.status]}</span></td>
                                        <td>{item.rating ? `★ ${item.rating}` : '—'}</td>
                                        <td>{item.tmdbRating ? item.tmdbRating.toLocaleString('ru-RU') : '—'}</td>
                                        <td>{item.watchedOn ? formatDate(item.watchedOn) : '—'}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                ) : (
                    <div className="grid">
                        {visible.slice(0, limit).map((item) => (
                            <div key={item.id}
                                className={`card-wrap ${selectedSet.has(item.id) ? 'card-selected' : ''} ${selecting ? 'card-selecting' : ''}`}
                                onClick={selecting ? (event) => {
                                    event.preventDefault()
                                    toggleSelect(item.id)
                                } : undefined}>
                                {selecting && (
                                    <label className="card-check" onClick={(event) => event.stopPropagation()}>
                                        <input type="checkbox" aria-label={`Выбрать «${item.title}»`}
                                            checked={selectedSet.has(item.id)}
                                            onChange={() => toggleSelect(item.id)} />
                                    </label>
                                )}
                                <MediaCard item={item} />
                            </div>
                        ))}
                    </div>
                )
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
            {confirmBatchDelete && (
                <Dialog title={`Удалить ${plural(selectedIds.length, 'запись', 'записи', 'записей')}?`}
                    onClose={() => setConfirmBatchDelete(false)}>
                    <p>Выбранные записи, их оценки, заметки и постеры исчезнут навсегда.</p>
                    <div className="actions">
                        <button type="button" className="button button-danger" disabled={batchPending}
                            onClick={() => void batchDelete()}>
                            {batchPending ? 'Удаляем…' : 'Удалить'}
                        </button>
                        <button type="button" className="button button-ghost" onClick={() => setConfirmBatchDelete(false)}>
                            Отмена
                        </button>
                    </div>
                </Dialog>
            )}
        </section>
    )
}
