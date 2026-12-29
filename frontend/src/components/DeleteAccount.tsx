import { useState } from 'react'
import type { FormEvent } from 'react'
import { errorText } from '../lib/text'
import { deleteAccount } from '../services/account'
import { useStore } from '../store/context'
import { Dialog } from './Dialog'

const confirmWord = 'удалить'

// Удаление своего аккаунта: нужны и пароль, и слово, чтобы не нажать случайно.
export function DeleteAccount() {
    const { userId, email } = useStore()
    const [open, setOpen] = useState(false)
    const [password, setPassword] = useState('')
    const [word, setWord] = useState('')
    const [error, setError] = useState('')
    const [pending, setPending] = useState(false)

    function close() {
        if (pending) return
        setOpen(false)
        setPassword('')
        setWord('')
        setError('')
    }

    async function handleSubmit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault()
        if (pending) return
        if (word.trim().toLowerCase() !== confirmWord) return setError(`Напишите слово «${confirmWord}».`)
        if (password === '') return setError('Введите пароль.')
        setPending(true)
        setError('')
        try {
            await deleteAccount(userId, email, password)
            // Полная загрузка страницы: в памяти не остаётся ничего от прежнего аккаунта.
            window.location.replace('/auth?deleted=1')
        } catch (reason: unknown) {
            setError(errorText(reason, 'Не удалось удалить аккаунт.'))
            setPending(false)
        }
    }

    return (
        <section>
            <h2>Удаление аккаунта</h2>
            <p className="hint">Удалит аккаунт {email} и всё, что в нём есть. Вернуть его будет нельзя.</p>
            <button type="button" className="button button-danger" onClick={() => setOpen(true)}>
                Удалить аккаунт
            </button>
            {open && (
                <Dialog title="Удалить аккаунт навсегда?" onClose={close}>
                    <p>
                        Исчезнут каталог, оценки, заметки, подборки, постеры и общие списки, которые создали вы, —
                        в том числе у друзей. То, что вы добавили в чужие списки, останется там без вашего имени.
                    </p>
                    <form onSubmit={(event) => void handleSubmit(event)} noValidate>
                        <input type="email" autoComplete="username" value={email} readOnly hidden />
                        <label className="field">
                            Ваш пароль
                            <input type="password" autoComplete="current-password" value={password}
                                onChange={(event) => setPassword(event.target.value)} />
                        </label>
                        <label className="field">
                            Напишите «{confirmWord}»
                            <input value={word} autoComplete="off" onChange={(event) => setWord(event.target.value)} />
                        </label>
                        {error && <p role="alert" className="field-error">{error}</p>}
                        <div className="actions">
                            <button type="submit" className="button button-danger" disabled={pending}>
                                {pending ? 'Удаляем…' : 'Удалить навсегда'}
                            </button>
                            <button type="button" className="button button-ghost" disabled={pending} onClick={close}>
                                Отмена
                            </button>
                        </div>
                    </form>
                </Dialog>
            )}
        </section>
    )
}
