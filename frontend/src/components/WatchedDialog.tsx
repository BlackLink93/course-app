import { useState } from 'react'
import { errorText, today } from '../lib/text'
import { useStore } from '../store/context'
import type { MediaItem } from '../types/media'
import { Dialog } from './Dialog'
import { RatingPicker } from './RatingPicker'

// Спрашивает оценку и впечатление сразу после просмотра.
export function WatchedDialog({ item, onClose }: { item: MediaItem; onClose: () => void }) {
    const { update, notify } = useStore()
    const [rating, setRating] = useState(item.rating)
    const [note, setNote] = useState(item.note)
    const [date, setDate] = useState(item.watchedOn ?? (item.status === 'watched' ? '' : today()))
    // Уже просмотренному без даты сегодняшний день сами не подставляем.
    const [rewatchCount, setRewatchCount] = useState(item.rewatchCount)
    const [pending, setPending] = useState(false)
    const [error, setError] = useState('')

    async function save() {
        if (pending) return
        setPending(true)
        setError('')
        try {
            await update(item.id, {
                status: 'watched',
                rating,
                note: note.trim(),
                watchedOn: date || null,
                rewatchCount,
            })
            notify('success', 'Просмотрено', `«${item.title}»${rating ? `, оценка ${rating}` : ''}`)
            onClose()
        } catch (error: unknown) {
            setError(errorText(error, 'Не удалось сохранить.'))
            setPending(false)
        }
    }

    return (
        <Dialog title={`Как вам «${item.title}»?`} onClose={onClose}>
            <RatingPicker value={rating} onChange={setRating} />
            <label className="field">
                Впечатление
                <textarea value={note} maxLength={2000} rows={3}
                    placeholder="Что запомнилось? Можно оставить пустым"
                    onChange={(event) => setNote(event.target.value)} />
            </label>
            <div className="field-row field-row-2">
                <label className="field">
                    Когда посмотрели
                    <input type="date" value={date} max={today()}
                        onChange={(event) => setDate(event.target.value)} />
                </label>
                <label className="field">
                    Пересмотров
                    <input inputMode="numeric" value={String(rewatchCount)}
                        onChange={(event) => {
                            const digits = event.target.value.replace(/\D/g, '').slice(0, 3)
                            setRewatchCount(digits === '' ? 0 : Math.min(999, Number(digits)))
                        }} />
                </label>
            </div>
            {error && <p role="alert" className="field-error">{error}</p>}
            <div className="actions">
                <button type="button" className="button" disabled={pending} onClick={() => void save()}>
                    {pending ? 'Сохраняем…' : 'Сохранить'}
                </button>
                <button type="button" className="button button-ghost" onClick={onClose}>Отмена</button>
            </div>
        </Dialog>
    )
}
