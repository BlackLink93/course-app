import { useState } from 'react'
import type { FormEvent } from 'react'
import { errorText, plural } from '../lib/text'
import { useStore } from '../store/context'
import { Dialog } from './Dialog'
import { Icon } from './Icon'

const currentYear = new Date().getFullYear()

// Киночеллендж: годовая цель просмотров с прогресс-баром.
export function GoalCard() {
    const { items, yearlyGoal, setYearlyGoal, notify } = useStore()
    const [open, setOpen] = useState(false)
    const [targetInput, setTargetInput] = useState(String(yearlyGoal ?? 30))
    const [pending, setPending] = useState(false)
    const [error, setError] = useState('')

    const watchedThisYear = items.filter(
        (item) => item.status === 'watched' && item.watchedOn?.startsWith(`${currentYear}-`),
    ).length

    const withoutDate = items.filter((item) => item.status === 'watched' && !item.watchedOn).length

    function openDialog() {
        setTargetInput(String(yearlyGoal ?? 30))
        setError('')
        setOpen(true)
    }

    async function handleSave(event: FormEvent<HTMLFormElement>) {
        event.preventDefault()
        if (pending) return
        const num = Number(targetInput)
        if (!Number.isInteger(num) || num < 1 || num > 1000) {
            return setError('Укажите целое число от 1 до 1000.')
        }
        setPending(true)
        setError('')
        try {
            await setYearlyGoal(num)
            notify('success', `Цель на ${currentYear} год сохранена`, `${plural(num, 'просмотр', 'просмотра', 'просмотров')}`)
            setOpen(false)
        } catch (err: unknown) {
            setError(errorText(err, 'Не удалось сохранить цель.'))
        } finally {
            setPending(false)
        }
    }

    async function handleRemove() {
        if (pending) return
        setPending(true)
        try {
            await setYearlyGoal(null)
            notify('info', 'Цель убрана')
            setOpen(false)
        } catch (err: unknown) {
            setError(errorText(err, 'Не удалось убрать цель.'))
        } finally {
            setPending(false)
        }
    }

    const percent = yearlyGoal ? Math.min(100, Math.round((watchedThisYear / yearlyGoal) * 100)) : 0
    const reached = yearlyGoal !== null && watchedThisYear >= yearlyGoal

    return (
        <>
            <div className="goal-card">
                <div className="goal-head">
                    <div className="goal-title">
                        <Icon name="target" size={22} />
                        <div>
                            <b>Киночеллендж {currentYear}</b>
                            <span className="hint">
                                {yearlyGoal
                                    ? reached
                                        ? `Цель выполнена! Просмотрено ${watchedThisYear} из ${yearlyGoal}`
                                        : `Просмотрено ${watchedThisYear} из ${yearlyGoal} (${percent}%)`
                                    : `В этом году просмотрено ${plural(watchedThisYear, 'запись', 'записи', 'записей')} — задайте цель`}
                            </span>
                        </div>
                    </div>
                    <button type="button" className="button button-small button-outline" onClick={openDialog}>
                        {yearlyGoal ? 'Изменить цель' : 'Поставить цель'}
                    </button>
                </div>
                {withoutDate > 0 && (
                    <p className="hint">
                        Без даты просмотра: {plural(withoutDate, 'запись', 'записи', 'записей')} — в цель не входит.
                        Дату можно указать в редактировании.
                    </p>
                )}
                {yearlyGoal && (
                    <div className="progress progress-thick" aria-label={`Выполнено ${percent}%`}>
                        <span style={{ width: `${percent}%` }} />
                    </div>
                )}
            </div>

            {open && (
                <Dialog title={`Киночеллендж ${currentYear}`} onClose={() => setOpen(false)}>
                    <form onSubmit={(event) => void handleSave(event)} noValidate>
                        <label className="field">
                            Сколько фильмов и сериалов хотите посмотреть за {currentYear} год?
                            <input inputMode="numeric" autoFocus value={targetInput} placeholder="50"
                                onChange={(event) => setTargetInput(event.target.value.replace(/\D/g, '').slice(0, 4))} />
                        </label>
                        {error && <p role="alert" className="field-error">{error}</p>}
                        <div className="actions" style={{ marginTop: 14 }}>
                            <button type="submit" className="button" disabled={pending}>
                                {pending ? 'Сохраняем…' : 'Сохранить'}
                            </button>
                            {yearlyGoal !== null && (
                                <button type="button" className="button button-ghost" disabled={pending}
                                    onClick={() => void handleRemove()}>
                                    Убрать цель
                                </button>
                            )}
                            <button type="button" className="button button-ghost" onClick={() => setOpen(false)}>
                                Отмена
                            </button>
                        </div>
                    </form>
                </Dialog>
            )}
        </>
    )
}
