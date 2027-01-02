import { useState } from 'react'
import type { FormEvent } from 'react'
import { useSearchParams } from 'react-router'
import { AlertsSettings } from '../components/AlertsSettings'
import { DeleteAccount } from '../components/DeleteAccount'
import { Dialog } from '../components/Dialog'
import { LinkRequests } from '../components/LinkRequests'
import { useSlow } from '../hooks/useSlow'
import { useTheme } from '../hooks/useTheme'
import { authErrorText, minPasswordLength } from '../lib/authErrors'
import { buildBackup, entryKey, missingMediaIds, parseCollections } from '../lib/backup'
import type { SavedCollection } from '../lib/backup'
import { decodeCsv, parseExternalCsv } from '../lib/csvImport'
import { supabase } from '../lib/supabase'
import { errorText, plural, today } from '../lib/text'
import { setWatchService, useWatchService, watchServices } from '../lib/watchService'
import { emptyMedia } from '../lib/emptyMedia'
import { enrichEntries, findPosters } from '../services/catalog'
import {
    addManyToCollection, createCollection as createSavedCollection, getCollections,
} from '../services/collections'
import { getMediaEntries, importMedia } from '../services/media'
import { useStore } from '../store/context'
import type { Collection, MediaDraft } from '../types/media'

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
    const {
        isDemo, items, collections, genres, email, reload, create, clearAll,
        createCollection, toggleCollectionItem, notify,
    } = useStore()
    const { theme, setTheme } = useTheme()
    const service = useWatchService()
    const [params] = useSearchParams()
    const [importing, setImporting] = useState(false)
    const [searching, setSearching] = useState(false)
    const [enriching, setEnriching] = useState(false)
    const [confirmClear, setConfirmClear] = useState(false)
    const [clearing, setClearing] = useState(false)
    const slow = useSlow(importing || searching || enriching)
    const withoutPoster = items.filter((item) => !item.posterPath && !item.tmdbPoster)
    const needsEnrich = items.filter((item) =>
        !item.tmdbId || item.tmdbRating === null || !item.director || !item.originalTitle || item.runtime === null,
    )

    function exportBackup() {
        const file = new Blob([JSON.stringify(buildBackup(items, collections), null, 2)], { type: 'application/json' })
        const link = document.createElement('a')
        link.href = URL.createObjectURL(file)
        link.download = `kinovecher-${today()}.json`
        link.click()
        setTimeout(() => URL.revokeObjectURL(link.href), 1000)
    }

    // Возвращает подборки из копии: недостающие создаёт, существующие дополняет.
    async function restoreCollections(saved: SavedCollection[]): Promise<number> {
        if (saved.length === 0) return 0
        const [allItems, current] = await Promise.all([getMediaEntries(), getCollections()])
        const byName = new Map(current.map((col) => [col.name.toLowerCase(), col]))
        for (const entry of saved) {
            const key = entry.name.toLowerCase()
            const target = byName.get(key) ?? await createSavedCollection(entry)
            const ids = missingMediaIds(entry, allItems, target.mediaIds)
            await addManyToCollection(target.id, ids)
            byName.set(key, { ...target, mediaIds: [...target.mediaIds, ...ids] })
        }
        return saved.length
    }

    async function importDemo(records: unknown[], saved: SavedCollection[], label?: string) {
        const all = [...items]
        const known = new Set(all.map(entryKey))
        let created = 0
        for (const entry of records.slice(0, 100)) {
            // В старой копии части полей нет: без них страницы сломаются.
            const draft = { ...emptyMedia, ...(entry as Partial<MediaDraft>) }
            if (known.has(entryKey(draft))) continue
            const item = await create(draft, null)
            known.add(entryKey(item))
            all.push(item)
            created += 1
        }
        const byName = new Map<string, Collection>(collections.map((col) => [col.name.toLowerCase(), col]))
        for (const entry of saved) {
            const key = entry.name.toLowerCase()
            const target = byName.get(key) ?? await createCollection(entry)
            const ids = missingMediaIds(entry, all, target.mediaIds)
            for (const id of ids) await toggleCollectionItem(target.id, id, true)
            byName.set(key, { ...target, mediaIds: [...target.mediaIds, ...ids] })
        }
        notify('success', `${label ? `${label}: добавлено` : 'Добавлено'}: ${created}`,
            saved.length > 0 ? `Подборок в файле: ${saved.length}` : undefined)
    }

    async function importRecords(records: unknown[], label?: string, saved: SavedCollection[] = []) {
        let created = 0
        let skipped = 0
        if (isDemo) {
            await importDemo(records, saved, label)
            return
        }
        try {
            for (let from = 0; from < records.length; from += chunkSize) {
                const result = await importMedia(records.slice(from, from + chunkSize))
                created += result.created
                skipped += result.skipped
            }
            const restored = await restoreCollections(saved)
            notify(
                'success',
                `${label ? `${label}: добавлено` : 'Добавлено'}: ${created}`,
                [skipped > 0 && `Уже были в каталоге: ${skipped}`, restored > 0 && `Подборок в файле: ${restored}`]
                    .filter(Boolean).join('. ') || undefined,
            )
        } catch (error: unknown) {
            const done = created > 0 ? ` До ошибки добавлено: ${created}.` : ''
            notify('error', 'Импорт не завершён', errorText(error, 'Попробуйте ещё раз.') + done)
        } finally {
            if (created > 0 || saved.length > 0) reload()
        }
    }

    async function importBackup(file: File | undefined) {
        if (!file || importing) return
        setImporting(true)
        try {
            if (file.size > maxBackupBytes) throw new Error('Файл слишком большой.')
            let content: { items?: unknown; collections?: unknown } | null
            try {
                content = JSON.parse(await file.text())
            } catch {
                throw new Error('Это не файл резервной копии.')
            }
            const records = content?.items
            if (!Array.isArray(records) || records.length === 0) throw new Error('В файле нет записей.')
            await importRecords(records, undefined, parseCollections(content?.collections))
        } catch (error: unknown) {
            notify('error', 'Копия не загружена', errorText(error, 'Попробуйте ещё раз.'))
        } finally {
            setImporting(false)
        }
    }

    async function importCsv(file: File | undefined) {
        if (!file || importing) return
        setImporting(true)
        try {
            if (file.size > maxBackupBytes) throw new Error('Файл слишком большой.')
            const fallbackGenre = genres.find((g) => g.id === 'drama')?.id ?? genres[0]?.id ?? 'drama'
            const { source, items: parsed } = parseExternalCsv(decodeCsv(await file.arrayBuffer()), fallbackGenre)
            await importRecords(parsed, source)
        } catch (error: unknown) {
            notify('error', 'CSV не загружен', errorText(error, 'Проверьте формат файла.'))
        } finally {
            setImporting(false)
        }
    }

    async function fillPosters() {
        setSearching(true)
        const total = withoutPoster.length
        try {
            const found = await findPosters(withoutPoster.map((item) => item.id))
            notify('success', `Найдено постеров: ${found}`,
                found < total ? `Не нашлись: ${total - found}. Проверьте название и год` : undefined)
        } catch (error: unknown) {
            notify('error', 'Постеры не загружены', errorText(error, 'Попробуйте ещё раз.'))
        } finally {
            setSearching(false)
            reload()
        }
    }

    async function enrichAll() {
        setEnriching(true)
        const total = needsEnrich.length
        try {
            const updated = await enrichEntries(needsEnrich.map((item) => item.id))
            notify('success', `Обновлено записей: ${updated}`,
                updated < total ? `Не удалось сопоставить: ${total - updated}` : undefined)
        } catch (error: unknown) {
            notify('error', 'Не удалось обновить метаданные', errorText(error, 'Попробуйте ещё раз.'))
        } finally {
            setEnriching(false)
            reload()
        }
    }

    async function handleClearAll() {
        if (clearing) return
        setClearing(true)
        try {
            await clearAll()
            setConfirmClear(false)
            notify('success', 'Каталог очищен')
        } catch (error: unknown) {
            notify('error', 'Не удалось очистить каталог', errorText(error, 'Попробуйте ещё раз.'))
        } finally {
            setClearing(false)
        }
    }

    async function signOutEverywhere() {
        const { error } = await supabase.auth.signOut({ scope: 'global' })
        if (error) notify('error', 'Не удалось выйти', 'Попробуйте ещё раз.')
    }

    return (
        <section className="container section settings">
            <h1>Настройки</h1>
            <p className="hint">{isDemo ? 'Демо-режим (данные хранятся локально в браузере)' : `Вы вошли как ${email}`}</p>

            <section>
                <h2>Оформление</h2>
                <div className="segmented" role="group" aria-label="Оформление">
                    {([['auto', 'Как на устройстве'], ['light', 'Светлое'], ['dark', 'Вечернее']] as const).map(([value, label]) => (
                        <button key={value} type="button" aria-pressed={theme === value} onClick={() => setTheme(value)}>{label}</button>
                    ))}
                </div>
            </section>

            <section>
                <h2>Где смотреть</h2>
                <p>Кнопка «Смотреть» откроет поиск фильма на этом сервисе. Если у фильма есть ссылка, откроется она: RUTUBE, VK Видео и YouTube — в окошке на сайте, остальное — в новой вкладке.</p>
                <div className="chips chips-wrap" role="group" aria-label="Где смотреть">
                    {watchServices.map(({ id, name }) => (
                        <button key={id} type="button" aria-pressed={service?.id === id} onClick={() => setWatchService(id)}>{name}</button>
                    ))}
                </div>
                <p className="hint">Есть ли фильм на сервисе, сайт заранее не знает. Выбор хранится на этом устройстве.</p>
            </section>

            <LinkRequests />

            {!isDemo && <AlertsSettings />}

            <section>
                <h2>Постеры и данные TMDB</h2>
                <p>
                    {isDemo
                        ? 'В демо-режиме используются встроенные иллюстрации по жанрам. Поиск постеров и метаданных в TMDB доступен после входа.'
                        : needsEnrich.length === 0 && withoutPoster.length === 0
                            ? 'У всех записей есть постеры и полные метаданные из TMDB.'
                            : `Без постера: ${withoutPoster.length}. Неполные данные TMDB (режиссёр, актёры, рейтинг): ${needsEnrich.length}.`}
                </p>
                {!isDemo && (withoutPoster.length > 0 || needsEnrich.length > 0) && (
                    <div className="actions">
                        {needsEnrich.length > 0 && (
                            <button type="button" className="button button-outline" disabled={enriching || searching}
                                onClick={() => void enrichAll()}>
                                {enriching ? 'Обновляем…' : 'Дозаполнить метаданные из TMDB'}
                            </button>
                        )}
                        {withoutPoster.length > 0 && (
                            <button type="button" className="button button-outline" disabled={searching || enriching}
                                onClick={() => void fillPosters()}>
                                {searching ? 'Ищем…' : 'Найти только постеры'}
                            </button>
                        )}
                    </div>
                )}
                <p className="hint">
                    Постеры, описания и площадки: <a href="https://www.themoviedb.org" target="_blank" rel="noopener noreferrer">TMDB</a>.
                    This product uses the TMDB API but is not endorsed or certified by TMDB.
                </p>
            </section>

            <section>
                <h2>Резервная копия и импорт</h2>
                <p>
                    В файле JSON будет {plural(items.length, 'запись', 'записи', 'записей')} с оценками, жанрами и заметками
                    и {plural(collections.length, 'подборка', 'подборки', 'подборок')}, без загруженных картинок.
                    Также можно перенести оценки из <b>Кинопоиска</b>, <b>Letterboxd</b> или <b>IMDb</b> в формате CSV.
                </p>
                <div className="actions">
                    <button type="button" className="button button-outline" disabled={items.length === 0} onClick={exportBackup}>
                        Скачать копию (JSON)
                    </button>
                    <label className="button button-outline">
                        {importing ? 'Загружаем…' : 'Загрузить JSON'}
                        <input type="file" accept="application/json,.json" className="visually-hidden" disabled={importing}
                            onChange={(event) => {
                                void importBackup(event.target.files?.[0])
                                event.target.value = ''
                            }} />
                    </label>
                    <label className="button button-outline">
                        {importing ? 'Загружаем…' : 'Импорт CSV (Кинопоиск / IMDb / Letterboxd)'}
                        <input type="file" accept=".csv,text/csv" className="visually-hidden" disabled={importing}
                            onChange={(event) => {
                                void importCsv(event.target.files?.[0])
                                event.target.value = ''
                            }} />
                    </label>
                </div>
                {slow && <p role="status" className="hint">Сервер просыпается, это может занять около минуты…</p>}
            </section>

            {!isDemo && (
                <section>
                    <h2>Безопасность</h2>
                    {params.has('reset') && <p>Вы перешли по ссылке из письма. Придумайте новый пароль.</p>}
                    <PasswordForm />
                    <p>Заходили с чужого устройства? Завершите все сеансы сразу, потом войдите заново.</p>
                    <button type="button" className="button button-outline" onClick={() => void signOutEverywhere()}>
                        Выйти на всех устройствах
                    </button>
                </section>
            )}

            <section>
                <h2>Данные каталога</h2>
                {isDemo && (
                    <button type="button" className="button button-outline" onClick={() => { reload(); notify('info', 'Демо-каталог восстановлен') }}>
                        Восстановить исходный демо-каталог
                    </button>
                )}
                <p className="hint">Удалит все фильмы, сериалы, подборки и загруженные постеры без возможности отмены.</p>
                <button type="button" className="button button-danger" disabled={items.length === 0}
                    onClick={() => setConfirmClear(true)}>
                    Очистить каталог
                </button>
            </section>

            {!isDemo && <DeleteAccount />}

            {confirmClear && (
                <Dialog title="Очистить весь каталог?" onClose={() => setConfirmClear(false)}>
                    <p>
                        Будут удалены все {plural(items.length, 'запись', 'записи', 'записей')}, подборки и загруженные постеры.
                        Советуем сначала скачать резервную копию.
                    </p>
                    <div className="actions">
                        <button type="button" className="button button-danger" disabled={clearing}
                            onClick={() => void handleClearAll()}>
                            {clearing ? 'Удаляем…' : 'Да, очистить всё'}
                        </button>
                        <button type="button" className="button button-ghost" onClick={() => setConfirmClear(false)}>
                            Отмена
                        </button>
                    </div>
                </Dialog>
            )}
        </section>
    )
}
