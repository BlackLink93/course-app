import { useCallback, useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { Icon } from '../components/Icon'
import { ListAccess } from '../components/ListAccess'
import { PosterArt } from '../components/PosterArt'
import { useCatalogSearch } from '../hooks/useCatalogSearch'
import { plannedDraft } from '../lib/draft'
import { errorText, kindLabels, plural } from '../lib/text'
import { getCatalogDetails, tmdbImage } from '../services/catalog'
import {
    addListItem, deleteListItem, getSharedListItems, getSharedLists, setListItemWatched,
} from '../services/sharedLists'
import { useStore } from '../store/context'
import type { MediaKind } from '../types/media'
import type { SharedList, SharedListDraft, SharedListItem } from '../types/sharedList'
import { ListsDemoNotice } from './ListsPage'

type ListState = { status: 'loading' } | { status: 'missing' } | { status: 'error'; message: string } |
    { status: 'ready'; list: SharedList; items: SharedListItem[] }

const refreshMs = 30_000

const sameTitle = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase()

export function SharedListPage() {
    const { id = '' } = useParams()
    const { isDemo } = useStore()
    if (isDemo) return <ListsDemoNotice />
    // key: другой список открывается с чистого листа.
    return <SharedListView key={id} id={id} />
}

function SharedListView({ id }: { id: string }) {
    const { userId, items: myItems, genres, create, notify } = useStore()
    const navigate = useNavigate()
    const [state, setState] = useState<ListState>({ status: 'loading' })
    const [query, setQuery] = useState('')
    const [pending, setPending] = useState(false)
    const [confirmId, setConfirmId] = useState('')
    const [showAccess, setShowAccess] = useState(false)
    const { items: suggestions, searching } = useCatalogSearch(query)

    const load = useCallback(async () => {
        const list = (await getSharedLists()).find((entry) => entry.id === id)
        if (!list) return setState({ status: 'missing' })
        const items = await getSharedListItems(id)
        setState({ status: 'ready', list, items })
    }, [id])

    // Друг мог что-то добавить: обновляем раз в полминуты и при возврате на вкладку.
    useEffect(() => {
        let active = true
        const refresh = () => {
            if (document.hidden) return
            load().catch((reason: unknown) => {
                // Список уже на экране — случайный сбой сети его не прячет.
                if (active) setState((current) => current.status === 'ready' ? current
                    : { status: 'error', message: errorText(reason, 'Не удалось загрузить список.') })
            })
        }
        refresh()
        const timer = setInterval(refresh, refreshMs)
        document.addEventListener('visibilitychange', refresh)
        return () => {
            active = false
            clearInterval(timer)
            document.removeEventListener('visibilitychange', refresh)
        }
    }, [load])

    if (state.status !== 'ready') {
        return (
            <section className="container section">
                <div className="empty">
                    {state.status === 'loading' && <p role="status">Загружаем список…</p>}
                    {state.status === 'missing' && (
                        <>
                            <h1>Список не найден</h1>
                            <p>Его удалили, или вы больше не участник.</p>
                        </>
                    )}
                    {state.status === 'error' && <p role="alert">{state.message}</p>}
                    {state.status !== 'loading' && <Link to="/lists" className="button">К моим спискам</Link>}
                </div>
            </section>
        )
    }

    const { list, items } = state
    const names = new Map(list.members.map((member) => [member.userId, member.name]))
    const text = query.trim()
    const inList = (entry: { title: string; kind: MediaKind; year: number | null }) =>
        items.some((item) => sameTitle(item.title, entry.title) && item.kind === entry.kind && item.year === entry.year)
    const planned = myItems.filter((item) => item.status === 'planned' && !inList(item))
    const sorted = [...items].sort((a, b) => Number(a.watched) - Number(b.watched))

    function changeItems(change: (current: SharedListItem[]) => SharedListItem[]) {
        setState((current) => current.status === 'ready' ? { ...current, items: change(current.items) } : current)
    }

    async function run(action: () => Promise<void>, title: string) {
        if (pending) return
        setPending(true)
        try {
            await action()
        } catch (reason: unknown) {
            notify('error', title, errorText(reason, 'Попробуйте ещё раз.'))
        } finally {
            setPending(false)
        }
    }

    function add(draft: SharedListDraft) {
        void run(async () => {
            const added = await addListItem(id, draft)
            changeItems((current) => [added, ...current])
            setQuery('')
            notify('success', 'Добавлено в общий список', `«${added.title}»`)
        }, 'Не удалось добавить')
    }

    function toggleWatched(item: SharedListItem) {
        void run(async () => {
            await setListItemWatched(item.id, !item.watched)
            changeItems((current) => current.map((old) => old.id === item.id ? { ...old, watched: !item.watched } : old))
        }, 'Не получилось')
    }

    function removeItem(item: SharedListItem) {
        void run(async () => {
            await deleteListItem(item.id)
            setConfirmId('')
            changeItems((current) => current.filter((old) => old.id !== item.id))
        }, 'Не удалось убрать')
    }

    function addToMyPlans(item: SharedListItem) {
        // Без номера в кинобазе жанр неизвестен: пусть человек заполнит форму сам.
        if (item.tmdbId === null) {
            navigate('/media/new', { state: { prefill: { title: item.title, kind: item.kind, year: item.year } } })
            return
        }
        const tmdbId = item.tmdbId
        void run(async () => {
            const details = await getCatalogDetails(item.kind, tmdbId)
            await create(plannedDraft(details, genres[0]?.id ?? 'drama', `Из списка «${list.name}»`), null)
            notify('success', 'Добавлено в ваши планы', `«${details.title}»`)
        }, 'Не удалось добавить')
    }

    return (
        <section className="container section">
            <div className="section-head">
                <div>
                    <h1>{list.name}</h1>
                    <p className="hint">{list.members.map((member) =>
                        member.userId === userId ? `${member.name} (вы)` : member.name).join(', ')}</p>
                </div>
                <div className="actions">
                    <Link to="/lists" className="button button-small button-ghost">Все списки</Link>
                    <button type="button" className="button button-small button-outline" onClick={() => setShowAccess(true)}>
                        <Icon name="users" size={18} /> {list.ownerId === userId ? 'Участники и ссылка' : 'Участники'}
                    </button>
                </div>
            </div>

            <div className="list-add">
                <label className="search">
                    <Icon name="search" />
                    <span className="visually-hidden">Что добавить в общий список</span>
                    <input type="search" value={query} maxLength={150} placeholder="Что добавить? Начните вводить название"
                        onChange={(event) => setQuery(event.target.value)} />
                </label>
                {planned.length > 0 && (
                    <select aria-label="Добавить из моих планов" value="" disabled={pending}
                        onChange={(event) => {
                            const item = planned.find((entry) => entry.id === event.target.value)
                            if (item) add(item)
                        }}>
                        <option value="">Из моих планов…</option>
                        {planned.map((item) => <option key={item.id} value={item.id}>{item.title} ({item.year})</option>)}
                    </select>
                )}
            </div>
            {text.length >= 2 && (
                <div className="suggestions list-suggestions">
                    <div className="suggestions-list">
                        {suggestions.map((choice) => {
                            const exists = inList(choice)
                            return (
                                <button key={`${choice.kind}-${choice.id}`} type="button" disabled={pending || exists}
                                    onClick={() => add({
                                        title: choice.title, kind: choice.kind, year: choice.year,
                                        tmdbId: choice.id, tmdbPoster: choice.poster,
                                    })}>
                                    {choice.poster
                                        ? <img src={tmdbImage(choice.poster, 'w92')} alt="" loading="lazy" />
                                        : <span className="no-poster"><Icon name="film" /></span>}
                                    <span>
                                        <b>{choice.title}</b>
                                        {[kindLabels[choice.kind], choice.year, exists && 'уже в списке'].filter(Boolean).join(' · ')}
                                    </span>
                                </button>
                            )
                        })}
                    </div>
                    <p className="hint">
                        {searching ? 'Ищем в кинобазе… ' : suggestions.length === 0 ? 'В кинобазе не нашлось. ' : 'Нет нужного? '}
                        Добавить «{text}» как{' '}
                        <button type="button" className="link" disabled={pending}
                            onClick={() => add({ title: text, kind: 'movie', year: null, tmdbId: null, tmdbPoster: null })}>фильм</button>
                        {' или '}
                        <button type="button" className="link" disabled={pending}
                            onClick={() => add({ title: text, kind: 'series', year: null, tmdbId: null, tmdbPoster: null })}>сериал</button>
                    </p>
                </div>
            )}

            {items.length === 0 ? (
                <div className="empty">
                    <h2>Пока пусто</h2>
                    <p>Добавьте первый фильм{list.ownerId === userId && list.members.length === 1 ? ' и пришлите другу ссылку-приглашение' : ''}.</p>
                </div>
            ) : (
                <>
                    <p className="hint list-count">
                        {plural(items.length, 'запись', 'записи', 'записей')}, посмотрели {items.filter((item) => item.watched).length}
                    </p>
                    <div className="grid">
                        {sorted.map((item) => {
                            const mine = myItems.some((entry) => entry.kind === item.kind &&
                                ((item.tmdbId !== null && entry.tmdbId === item.tmdbId) || sameTitle(entry.title, item.title)))
                            return (
                                <article key={item.id} className={`rec-card list-card ${item.watched ? 'list-card-watched' : ''}`}>
                                    <div className="poster">
                                        {item.tmdbPoster
                                            ? <img src={tmdbImage(item.tmdbPoster, 'w500')} alt="" loading="lazy" />
                                            : <PosterArt title={item.title} genre="" />}
                                    </div>
                                    <h3>{item.title}</h3>
                                    <p className="meta">{[kindLabels[item.kind], item.year].filter(Boolean).join(' · ')}</p>
                                    <p className="meta">
                                        Добавлено: {item.addedBy === userId ? 'вами' : names.get(item.addedBy ?? '') ?? 'бывший участник'}
                                    </p>
                                    <div className="list-card-actions">
                                        <button type="button" className={`button button-small ${item.watched ? '' : 'button-outline'}`}
                                            aria-pressed={item.watched} disabled={pending} onClick={() => toggleWatched(item)}>
                                            <Icon name="check" size={16} /> {item.watched ? 'Посмотрели' : 'Отметить'}
                                        </button>
                                        {!mine && (
                                            <button type="button" className="button button-small button-outline" disabled={pending}
                                                onClick={() => addToMyPlans(item)}>
                                                <Icon name="plus" size={16} /> Себе в планы
                                            </button>
                                        )}
                                        {confirmId === item.id ? (
                                            <button type="button" className="button button-small button-danger" autoFocus
                                                disabled={pending} onBlur={() => setConfirmId('')} onClick={() => removeItem(item)}>
                                                Точно убрать?
                                            </button>
                                        ) : (
                                            <button type="button" className="button button-small button-ghost" disabled={pending}
                                                aria-label={`Убрать «${item.title}» из списка`} title="Убрать из списка"
                                                onClick={() => setConfirmId(item.id)}>
                                                <Icon name="trash" size={16} />
                                            </button>
                                        )}
                                    </div>
                                </article>
                            )
                        })}
                    </div>
                </>
            )}
            {showAccess && (
                <ListAccess list={list} onClose={() => setShowAccess(false)}
                    onChanged={() => void load().catch(() => undefined)} />
            )}
        </section>
    )
}
