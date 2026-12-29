import { useState } from 'react'
import type { FormEvent } from 'react'
import { useSearchParams } from 'react-router'
import { useSlow } from '../hooks/useSlow'
import { useTheme } from '../hooks/useTheme'
import { authErrorText, minPasswordLength } from '../lib/authErrors'
import { supabase } from '../lib/supabase'
import { errorText, plural, today } from '../lib/text'
import { findPosters } from '../services/catalog'
import { importMedia } from '../services/media'
import { useStore } from '../store/context'

// Поля, которые попадают в резервную копию. Постеров и id в ней нет.
const backupFields = [
    'title', 'description', 'kind', 'status', 'year', 'rating', 'genre', 'favorite', 'note',
    'watchedOn', 'runtime', 'position', 'season', 'episode', 'seasonEpisodes', 'watchUrl', 'tmdbPoster',
] as const

const maxBackupBytes = 20 * 1024 * 1024
const chunkSize = 500

function PasswordForm() {
    const { notify } = useStore()
    const [password, setPassword] = useState('')
    const [error, setError] = useState('')
    const [pending, setPending] = useState(false)

    async function handleSubmit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault()
        if (pending) return
        if (password.length < minPasswordLength) {
            setError(`Нужно не меньше ${minPasswordLength} символов.`)
            return
        }
        setPending(true)
        setError('')
        const { error } = await supabase.auth.updateUser({ password })
        setPending(false)
        if (error) {
            setError(authErrorText(error))
            return
        }
        setPassword('')
        notify('success', 'Пароль изменён')
    }

    return (
        <form onSubmit={(event) => void handleSubmit(event)}>
            <label className="field">
                Новый пароль
                <input type="password" autoComplete="new-password" value={password}
                    onChange={(event) => setPassword(event.target.value)} />
            </label>
            {error && <p role="alert" className="field-error">{error}</p>}
            <button type="submit" className="button button-outline" disabled={pending}>
                {pending ? 'Меняем…' : 'Сменить пароль'}
            </button>
        </form>
    )
}

export function SettingsPage() {
    const { items, email, accessToken, reload, notify } = useStore()
    const { theme, setTheme } = useTheme()
    const [params] = useSearchParams()
    const [importing, setImporting] = useState(false)
    const [searching, setSearching] = useState(false)
    const slow = useSlow(importing || searching)
    const withoutPoster = items.filter((item) => !item.posterPath && !item.tmdbPoster)

    function exportBackup() {
        const data = items.map((item) =>
            Object.fromEntries(backupFields.map((name) => [name, item[name]])))
        const file = new Blob([JSON.stringify({ version: 1, items: data }, null, 2)], { type: 'application/json' })
        const link = document.createElement('a')
        link.href = URL.createObjectURL(file)
        link.download = `kinovecher-${today()}.json`
        link.click()
        setTimeout(() => URL.revokeObjectURL(link.href), 1000)
    }

    async function importBackup(file: File | undefined) {
        if (!file || importing) return
        setImporting(true)
        let created = 0
        let skipped = 0
        try {
            if (file.size > maxBackupBytes) throw new Error('Файл слишком большой.')
            let content: { items?: unknown } | null
            try {
                content = JSON.parse(await file.text())
            } catch {
                throw new Error('Это не файл резервной копии.')
            }
            const records = content?.items
            if (!Array.isArray(records) || records.length === 0) throw new Error('В файле нет записей.')
            for (let from = 0; from < records.length; from += chunkSize) {
                const result = await importMedia(records.slice(from, from + chunkSize), accessToken)
                created += result.created
                skipped += result.skipped
            }
            notify('success', `Добавлено: ${created}`, skipped > 0 ? `Уже были в каталоге: ${skipped}` : undefined)
        } catch (error: unknown) {
            const done = created > 0 ? ` До ошибки добавлено: ${created}.` : ''
            notify('error', 'Копия не загружена', errorText(error, 'Попробуйте ещё раз.') + done)
        } finally {
            setImporting(false)
            if (created > 0) reload()
        }
    }

    async function fillPosters() {
        setSearching(true)
        const total = withoutPoster.length
        try {
            const found = await findPosters(withoutPoster.map((item) => item.id), accessToken)
            notify('success', `Найдено постеров: ${found}`,
                found < total ? `Не нашлись: ${total - found}. Проверьте название и год` : undefined)
        } catch (error: unknown) {
            notify('error', 'Постеры не загружены', errorText(error, 'Попробуйте ещё раз.'))
        } finally {
            // Часть постеров могла найтись и до ошибки.
            setSearching(false)
            reload()
        }
    }

    async function signOutEverywhere() {
        const { error } = await supabase.auth.signOut({ scope: 'global' })
        if (error) notify('error', 'Не удалось выйти', 'Попробуйте ещё раз.')
    }

    return (
        <section className="container section settings">
            <h1>Настройки</h1>
            <p className="hint">Вы вошли как {email}</p>

            <section>
                <h2>Оформление</h2>
                <div className="segmented" role="group" aria-label="Оформление">
                    {([['auto', 'Как на устройстве'], ['light', 'Светлое'], ['dark', 'Вечернее']] as const).map(([value, label]) => (
                        <button key={value} type="button" aria-pressed={theme === value} onClick={() => setTheme(value)}>{label}</button>
                    ))}
                </div>
            </section>

            <section>
                <h2>Постеры</h2>
                <p>
                    {withoutPoster.length === 0
                        ? 'У всех записей есть постер.'
                        : `Без настоящего постера: ${plural(withoutPoster.length, 'запись', 'записи', 'записей')}. Сайт поищет их по названию и году.`}
                </p>
                {withoutPoster.length > 0 && (
                    <button type="button" className="button button-outline" disabled={searching} onClick={() => void fillPosters()}>
                        {searching ? 'Ищем…' : 'Найти постеры'}
                    </button>
                )}
                <p className="hint">
                    Постеры и описания: <a href="https://www.themoviedb.org" target="_blank" rel="noopener noreferrer">TMDB</a>.
                    This product uses the TMDB API but is not endorsed or certified by TMDB.
                </p>
            </section>

            <section>
                <h2>Резервная копия</h2>
                <p>
                    В файле будет {plural(items.length, 'запись', 'записи', 'записей')} с оценками и заметками, без загруженных вами картинок.
                    При загрузке копии записи, которые уже есть в каталоге, не повторяются.
                </p>
                <div className="actions">
                    <button type="button" className="button button-outline" disabled={items.length === 0} onClick={exportBackup}>
                        Скачать копию
                    </button>
                    <label className="button button-ghost">
                        {importing ? 'Загружаем…' : 'Загрузить копию'}
                        <input type="file" accept="application/json,.json" className="visually-hidden" disabled={importing}
                            onChange={(event) => {
                                void importBackup(event.target.files?.[0])
                                event.target.value = ''
                            }} />
                    </label>
                </div>
                {slow && <p role="status" className="hint">Сервер просыпается, это может занять около минуты…</p>}
            </section>

            <section>
                <h2>Безопасность</h2>
                {params.has('reset') && <p>Вы перешли по ссылке из письма. Придумайте новый пароль.</p>}
                <PasswordForm />
                <p>Заходили с чужого устройства? Завершите все сеансы сразу, потом войдите заново.</p>
                <button type="button" className="button button-outline" onClick={() => void signOutEverywhere()}>
                    Выйти на всех устройствах
                </button>
            </section>
        </section>
    )
}
