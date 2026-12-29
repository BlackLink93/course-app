import { useState } from 'react'
import type { FormEvent } from 'react'
import { errorText, plural } from '../lib/text'
import { useStore } from '../store/context'
import type { Collection } from '../types/media'
import { Dialog } from './Dialog'
import { Icon } from './Icon'

// Управление личными подборками: создание, переименование и удаление.
export function CollectionsDialog({ onClose }: { onClose: () => void }) {
    const { collections, createCollection, updateCollection, deleteCollection, notify } = useStore()
    const [editing, setEditing] = useState<Collection | null>(null)
    const [name, setName] = useState('')
    const [description, setDescription] = useState('')
    const [error, setError] = useState('')
    const [pending, setPending] = useState(false)

    function startEdit(col: Collection) {
        setEditing(col)
        setName(col.name)
        setDescription(col.description)
        setError('')
    }

    function resetForm() {
        setEditing(null)
        setName('')
        setDescription('')
        setError('')
    }

    async function handleSubmit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault()
        if (pending) return
        const trimmed = name.trim()
        if (trimmed === '') return setError('Введите название подборки.')
        if (trimmed.length > 80) return setError('Название не длиннее 80 символов.')
        setPending(true)
        setError('')
        try {
            if (editing) {
                await updateCollection(editing.id, { name: trimmed, description: description.trim() })
                notify('success', 'Подборка обновлена')
            } else {
                await createCollection({ name: trimmed, description: description.trim() })
                notify('success', 'Подборка создана', `«${trimmed}»`)
            }
            resetForm()
        } catch (err: unknown) {
            setError(errorText(err, 'Не удалось сохранить подборку.'))
        } finally {
            setPending(false)
        }
    }

    async function handleDelete(col: Collection) {
        if (pending) return
        setPending(true)
        try {
            await deleteCollection(col.id)
            if (editing?.id === col.id) resetForm()
            notify('success', 'Подборка удалена', `«${col.name}»`)
        } catch (err: unknown) {
            setError(errorText(err, 'Не удалось удалить подборку.'))
        } finally {
            setPending(false)
        }
    }

    return (
        <Dialog title="Мои подборки" onClose={onClose}>
            <form className="collection-form" onSubmit={(event) => void handleSubmit(event)} noValidate>
                <label className="field">
                    {editing ? 'Новое название' : 'Название подборки'}
                    <input value={name} maxLength={80} placeholder="Например: На вечер с друзьями"
                        onChange={(event) => setName(event.target.value)} />
                </label>
                <label className="field">
                    Описание (необязательно)
                    <input value={description} maxLength={300} placeholder="Короткая заметка о подборке"
                        onChange={(event) => setDescription(event.target.value)} />
                </label>
                {error && <p role="alert" className="field-error">{error}</p>}
                <div className="actions">
                    <button type="submit" className="button button-small" disabled={pending}>
                        {editing ? 'Сохранить' : 'Создать подборку'}
                    </button>
                    {editing && (
                        <button type="button" className="button button-small button-ghost" onClick={resetForm}>
                            Отмена
                        </button>
                    )}
                </div>
            </form>

            {collections.length > 0 ? (
                <ul className="collection-list">
                    {collections.map((col) => (
                        <li key={col.id}>
                            <div>
                                <b>{col.name}</b>
                                <span className="hint">
                                    {plural(col.mediaIds.length, 'запись', 'записи', 'записей')}
                                    {col.description ? ` · ${col.description}` : ''}
                                </span>
                            </div>
                            <div className="collection-actions">
                                <button type="button" className="link" disabled={pending} onClick={() => startEdit(col)}>
                                    Изменить
                                </button>
                                <button type="button" className="button button-small button-ghost"
                                    aria-label={`Удалить подборку «${col.name}»`} disabled={pending}
                                    onClick={() => void handleDelete(col)}>
                                    <Icon name="trash" size={16} />
                                </button>
                            </div>
                        </li>
                    ))}
                </ul>
            ) : (
                <p className="hint">Подборок пока нет. Создайте первую, чтобы группировать фильмы по настроению.</p>
            )}

            <div className="actions">
                <button type="button" className="button button-ghost" onClick={onClose}>Закрыть</button>
            </div>
        </Dialog>
    )
}
