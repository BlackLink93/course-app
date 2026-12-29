import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { Icon } from '../components/Icon'
import { readListName, saveListName } from '../lib/listName'
import { errorText, plural } from '../lib/text'
import { createSharedList, getInviteInfo, getSharedLists, joinSharedList } from '../services/sharedLists'
import type { InviteInfo } from '../services/sharedLists'
import { useStore } from '../store/context'
import type { SharedList } from '../types/sharedList'

// Общие списки хранятся в базе, поэтому без входа они не работают.
export function ListsDemoNotice() {
    const { exitDemo } = useStore()
    const navigate = useNavigate()
    return (
        <section className="container section">
            <div className="empty">
                <h1>Смотрим вместе</h1>
                <p>Общий список с друзьями доступен после входа в аккаунт.</p>
                <button type="button" className="button" onClick={() => {
                    const from = window.location.pathname
                    exitDemo?.()
                    navigate('/auth', { replace: true, state: { from } })
                }}>
                    Войти или создать аккаунт
                </button>
            </div>
        </section>
    )
}

function NameField({ value, onChange }: { value: string; onChange: (value: string) => void }) {
    return (
        <label className="field">
            Как вас подписать для друзей
            <input value={value} maxLength={40} placeholder="Например: Саша" autoComplete="nickname"
                onChange={(event) => onChange(event.target.value)} />
        </label>
    )
}

export function ListsPage() {
    const { isDemo, userId } = useStore()
    const navigate = useNavigate()
    const [lists, setLists] = useState<SharedList[] | null>(null)
    const [loadError, setLoadError] = useState('')
    const [attempt, setAttempt] = useState(0)
    const [name, setName] = useState('')
    const [displayName, setDisplayName] = useState(() => readListName(userId))
    const [error, setError] = useState('')
    const [pending, setPending] = useState(false)

    useEffect(() => {
        if (isDemo) return
        let active = true
        getSharedLists()
            .then((loaded) => { if (active) { setLists(loaded); setLoadError('') } })
            .catch((reason: unknown) => { if (active) setLoadError(errorText(reason, 'Не удалось загрузить списки.')) })
        return () => { active = false }
    }, [isDemo, attempt])

    if (isDemo) return <ListsDemoNotice />

    async function handleSubmit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault()
        if (pending) return
        if (name.trim() === '') return setError('Введите название списка.')
        if (displayName.trim() === '') return setError('Укажите имя, которое увидят друзья.')
        setPending(true)
        setError('')
        try {
            const id = await createSharedList(name, displayName)
            saveListName(userId, displayName.trim())
            navigate(`/lists/${id}`)
        } catch (reason: unknown) {
            setError(errorText(reason, 'Не удалось создать список.'))
            setPending(false)
        }
    }

    return (
        <section className="container section lists">
            <h1>Смотрим вместе</h1>
            <p className="lists-intro">
                Общий список, куда фильмы добавляете и вы, и друзья. Они видят только этот список и имя,
                которое вы укажете. Ваш каталог, оценки и почта остаются закрытыми.
            </p>
            {loadError ? (
                <div className="lists-error">
                    <p role="alert">{loadError}</p>
                    <button type="button" className="button button-outline" onClick={() => setAttempt((value) => value + 1)}>
                        Повторить
                    </button>
                </div>
            ) : lists === null ? (
                <p role="status" className="hint">Загружаем списки…</p>
            ) : lists.length > 0 && (
                <ul className="lists-grid">
                    {lists.map((list) => (
                        <li key={list.id}>
                            <Link to={`/lists/${list.id}`} className="tile">
                                <Icon name="users" size={30} />
                                <span>
                                    <b>{list.name}</b>
                                    {plural(list.count, 'запись', 'записи', 'записей')} · {plural(list.members.length, 'участник', 'участника', 'участников')}
                                </span>
                            </Link>
                        </li>
                    ))}
                </ul>
            )}

            <form className="lists-form" onSubmit={(event) => void handleSubmit(event)} noValidate>
                <h2>Новый список</h2>
                <label className="field">
                    Название
                    <input value={name} maxLength={80} placeholder="Например: Пятничное кино"
                        onChange={(event) => setName(event.target.value)} />
                </label>
                <NameField value={displayName} onChange={setDisplayName} />
                {error && <p role="alert" className="field-error">{error}</p>}
                <button type="submit" className="button" disabled={pending}>
                    {pending ? 'Создаём…' : 'Создать список'}
                </button>
            </form>
        </section>
    )
}

type InviteState = { status: 'loading' } | { status: 'missing' } | { status: 'error'; message: string } |
    { status: 'ready'; info: InviteInfo }

// Страница по ссылке-приглашению. Вступаем только по кнопке, а не при открытии.
export function JoinListPage() {
    const { token = '' } = useParams()
    const { isDemo, userId, notify } = useStore()
    const navigate = useNavigate()
    const [state, setState] = useState<InviteState>({ status: 'loading' })
    const [displayName, setDisplayName] = useState(() => readListName(userId))
    const [error, setError] = useState('')
    const [pending, setPending] = useState(false)

    useEffect(() => {
        if (isDemo) return
        let active = true
        getInviteInfo(token)
            .then((info) => { if (active) setState(info ? { status: 'ready', info } : { status: 'missing' }) })
            .catch((reason: unknown) => {
                if (active) setState({ status: 'error', message: errorText(reason, 'Не удалось открыть приглашение.') })
            })
        return () => { active = false }
    }, [token, isDemo])

    if (isDemo) return <ListsDemoNotice />

    async function handleSubmit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault()
        if (pending) return
        if (displayName.trim() === '') return setError('Укажите имя, которое увидят друзья.')
        setPending(true)
        setError('')
        try {
            const id = await joinSharedList(token, displayName)
            if (!id) return setState({ status: 'missing' })
            saveListName(userId, displayName.trim())
            notify('success', 'Вы в списке')
            navigate(`/lists/${id}`, { replace: true })
        } catch (reason: unknown) {
            setError(errorText(reason, 'Не удалось вступить в список.'))
            setPending(false)
        }
    }

    if (state.status !== 'ready') {
        return (
            <section className="container section">
                <div className="empty">
                    {state.status === 'loading' && <p role="status">Открываем приглашение…</p>}
                    {state.status === 'missing' && (
                        <>
                            <h1>Приглашение не действует</h1>
                            <p>Владелец списка закрыл ссылку. Попросите прислать новую.</p>
                        </>
                    )}
                    {state.status === 'error' && <p role="alert">{state.message}</p>}
                    {state.status !== 'loading' && <Link to="/lists" className="button">К моим спискам</Link>}
                </div>
            </section>
        )
    }

    return (
        <section className="container section lists">
            <h1>Вас зовут в общий список</h1>
            <p className="lists-intro">
                {state.info.ownerName} приглашает в «{state.info.name}». Участники увидят только имя,
                которое вы укажете, и то, что вы добавите в этот список.
            </p>
            <form className="lists-form" onSubmit={(event) => void handleSubmit(event)} noValidate>
                <NameField value={displayName} onChange={setDisplayName} />
                {error && <p role="alert" className="field-error">{error}</p>}
                <button type="submit" className="button" disabled={pending}>
                    {pending ? 'Вступаем…' : 'Вступить в список'}
                </button>
            </form>
        </section>
    )
}
