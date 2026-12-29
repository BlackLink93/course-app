import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router'
import { errorText } from '../lib/text'
import {
    createInvite, deleteInvite, deleteSharedList, getInvite, removeListMember, renameSharedList,
} from '../services/sharedLists'
import { useStore } from '../store/context'
import type { SharedList } from '../types/sharedList'
import { Dialog } from './Dialog'
import { Icon } from './Icon'

type ListAccessProps = { list: SharedList; onClose: () => void; onChanged: () => void }

// Участники, приглашение и удаление списка. Права проверяет база, здесь только кнопки.
export function ListAccess({ list, onClose, onChanged }: ListAccessProps) {
    const { userId, notify } = useStore()
    const navigate = useNavigate()
    const isOwner = list.ownerId === userId
    // undefined — ещё не знаем, null — приглашения нет.
    const [token, setToken] = useState<string | null | undefined>(undefined)
    const [name, setName] = useState(list.name)
    const [confirm, setConfirm] = useState('')
    const [error, setError] = useState('')
    const [pending, setPending] = useState(false)

    useEffect(() => {
        if (!isOwner) return
        let active = true
        getInvite(list.id)
            .then((found) => { if (active) setToken(found) })
            .catch((reason: unknown) => { if (active) setError(errorText(reason, 'Не удалось получить приглашение.')) })
        return () => { active = false }
    }, [isOwner, list.id])

    async function run(action: () => Promise<void>) {
        if (pending) return
        setPending(true)
        setError('')
        try {
            await action()
        } catch (reason: unknown) {
            setError(errorText(reason, 'Не получилось. Попробуйте ещё раз.'))
        } finally {
            setPending(false)
        }
    }

    async function copy(value: string) {
        const url = `${window.location.origin}/lists/join/${value}`
        try {
            await navigator.clipboard.writeText(url)
            notify('success', 'Ссылка скопирована', 'Отправьте её другу')
        } catch {
            notify('info', 'Ссылка-приглашение', url)
        }
    }

    // Кнопка срабатывает со второго нажатия.
    function dangerButton(key: string, label: string, question: string, action: () => Promise<void>) {
        return confirm === key ? (
            <button type="button" className="button button-small button-danger" autoFocus disabled={pending}
                onBlur={() => setConfirm('')} onClick={() => void run(action)}>{question}</button>
        ) : (
            <button type="button" className="button button-small button-outline" disabled={pending}
                onClick={() => setConfirm(key)}>{label}</button>
        )
    }

    return (
        <Dialog title="Участники" onClose={onClose}>
            <ul className="collection-list">
                {list.members.map((member) => (
                    <li key={member.userId} className="collection-row collection-row-top">
                        <div>
                            <b>{member.name}{member.userId === userId ? ' (вы)' : ''}</b>
                            {member.userId === list.ownerId && <span className="hint">Владелец списка</span>}
                        </div>
                        {isOwner && member.userId !== userId && dangerButton(member.userId, 'Убрать', 'Точно убрать?', async () => {
                            await removeListMember(list.id, member.userId)
                            setToken(null)
                            setConfirm('')
                            onChanged()
                            notify('info', 'Участник убран', 'Старая ссылка больше не действует')
                        })}
                    </li>
                ))}
            </ul>

            {isOwner && (
                <>
                    <div className="list-invite">
                        <b>Приглашение</b>
                        <p className="hint">
                            {token
                                ? 'Вступить может любой, у кого есть эта ссылка. Когда все соберутся, закройте её.'
                                : 'Создайте ссылку и отправьте другу. Ему понадобится аккаунт на сайте.'}
                        </p>
                        <div className="actions">
                            {token ? (
                                <>
                                    <button type="button" className="button button-small" onClick={() => void copy(token)}>
                                        <Icon name="copy" size={14} /> Копировать ссылку
                                    </button>
                                    <button type="button" className="button button-small button-outline" disabled={pending}
                                        onClick={() => void run(async () => {
                                            await deleteInvite(list.id)
                                            setToken(null)
                                        })}>
                                        Закрыть ссылку
                                    </button>
                                </>
                            ) : (
                                <button type="button" className="button button-small" disabled={pending || token === undefined}
                                    onClick={() => void run(async () => {
                                        const created = await createInvite(list.id)
                                        setToken(created)
                                        await copy(created)
                                    })}>
                                    <Icon name="share" size={14} /> Создать ссылку
                                </button>
                            )}
                        </div>
                    </div>
                    <form className="list-rename" onSubmit={(event) => {
                        event.preventDefault()
                        if (name.trim() === '') return setError('Введите название списка.')
                        void run(async () => {
                            await renameSharedList(list.id, name)
                            onChanged()
                            notify('success', 'Название изменено')
                        })
                    }}>
                        <label className="field">
                            Название списка
                            <input value={name} maxLength={80} onChange={(event) => setName(event.target.value)} />
                        </label>
                        <button type="submit" className="button button-small button-outline"
                            disabled={pending || name.trim() === list.name}>Сохранить</button>
                    </form>
                </>
            )}
            {error && <p role="alert" className="field-error">{error}</p>}
            <div className="actions">
                {isOwner
                    ? dangerButton('list', 'Удалить список', 'Точно удалить у всех?', async () => {
                        await deleteSharedList(list.id)
                        navigate('/lists', { replace: true })
                        notify('success', 'Список удалён', `«${list.name}»`)
                    })
                    : dangerButton('leave', 'Выйти из списка', 'Точно выйти?', async () => {
                        await removeListMember(list.id, userId)
                        navigate('/lists', { replace: true })
                        notify('info', 'Вы вышли из списка', `«${list.name}»`)
                    })}
                <button type="button" className="button button-small button-ghost" onClick={onClose}>Закрыть</button>
            </div>
        </Dialog>
    )
}
