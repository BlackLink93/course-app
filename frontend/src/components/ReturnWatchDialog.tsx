import { useEffect, useState } from 'react'
import { errorText, formatMinutes, getProgress } from '../lib/text'
import {
    clearWatchSession, elapsedMinutes, estimateWatchedMinute, readWatchSession,
} from '../lib/watchSession'
import type { WatchSession } from '../lib/watchSession'
import { useStore } from '../store/context'
import { Dialog } from './Dialog'
import { Icon } from './Icon'
import { WatchedDialog } from './WatchedDialog'

// Через сколько секунд после клика «Смотреть» спрашивать результат при возвращении.
const minAwayMs = 10_000

// Следит за возвращением на вкладку «КиноВечера» после перехода на Кинопоиск
// и предлагает в один клик отметить серию, минуту остановки или оценку.
export function ReturnWatchDialog() {
    const { items, load, update, notify } = useStore()
    const [session, setSession] = useState<WatchSession | null>(null)
    const [elapsed, setElapsed] = useState(0)
    const [minuteInput, setMinuteInput] = useState('')
    const [pending, setPending] = useState(false)
    const [error, setError] = useState('')
    const [rateMediaId, setRateMediaId] = useState<string | null>(null)

    useEffect(() => {
        function checkReturn() {
            if (document.visibilityState !== 'visible' || load.status !== 'success') return
            // Окно уже открыто — не затираем то, что человек вводит.
            if (document.querySelector('dialog[open]')) return
            const active = readWatchSession()
            if (!active) return
            if (Date.now() - active.startedAt < minAwayMs) return
            const found = items.find((entry) => entry.id === active.mediaId)
            if (!found) {
                clearWatchSession()
                return
            }
            const mins = elapsedMinutes(active)
            const estimated = estimateWatchedMinute(active, found.runtime)
            setElapsed(mins)
            setMinuteInput(String(estimated))
            setError('')
            setSession(active)
        }

        const onVisibility = () => checkReturn()
        const onFocus = () => checkReturn()
        document.addEventListener('visibilitychange', onVisibility)
        window.addEventListener('focus', onFocus)
        return () => {
            document.removeEventListener('visibilitychange', onVisibility)
            window.removeEventListener('focus', onFocus)
        }
    }, [items, load.status])

    const rateItem = rateMediaId ? items.find((entry) => entry.id === rateMediaId) ?? null : null
    if (rateItem) {
        return <WatchedDialog item={rateItem} onClose={() => setRateMediaId(null)} />
    }

    const item = session ? items.find((entry) => entry.id === session.mediaId) ?? null : null
    if (!session || !item) return null

    const currentItem = item
    const episode = currentItem.episode ?? 0
    const seasonDone = currentItem.kind === 'series' &&
        currentItem.seasonEpisodes !== null && episode >= currentItem.seasonEpisodes
    const likelyFinished = currentItem.kind === 'movie' &&
        currentItem.runtime !== null &&
        Number(minuteInput || 0) >= Math.round(currentItem.runtime * 0.85)

    function dismiss() {
        clearWatchSession()
        setSession(null)
    }

    function openRating() {
        clearWatchSession()
        setSession(null)
        setRateMediaId(currentItem.id)
    }

    async function saveMovieMinute() {
        if (pending) return
        const value = minuteInput === '' ? 0 : Number(minuteInput)
        if (!Number.isInteger(value) || value < 0 || value > 1000) {
            return setError('Укажите целое число от 0 до 1000.')
        }
        if (currentItem.runtime !== null && value > currentItem.runtime) {
            return setError(`Не больше длительности фильма (${currentItem.runtime} мин).`)
        }
        setPending(true)
        setError('')
        try {
            const saved = await update(currentItem.id, { status: 'watching', position: value })
            clearWatchSession()
            setSession(null)
            notify('success', 'Прогресс сохранён', `«${saved.title}»: ${getProgress(saved).text}`)
        } catch (err: unknown) {
            setError(errorText(err, 'Не удалось сохранить.'))
        } finally {
            setPending(false)
        }
    }

    async function markNextEpisode() {
        if (pending) return
        setPending(true)
        setError('')
        try {
            const patch = seasonDone
                ? { status: 'watching' as const, season: (currentItem.season ?? 1) + 1, episode: 1, seasonEpisodes: null }
                : { status: 'watching' as const, season: currentItem.season ?? 1, episode: episode + 1 }
            const saved = await update(currentItem.id, patch)
            clearWatchSession()
            setSession(null)
            notify('success', 'Серия отмечена', `«${saved.title}»: ${getProgress(saved).text}`)
        } catch (err: unknown) {
            setError(errorText(err, 'Не удалось сохранить.'))
        } finally {
            setPending(false)
        }
    }

    return (
        <Dialog title={`Как прошёл просмотр «${currentItem.title}»?`} onClose={dismiss}>
            <p className="hint">
                {elapsed >= 1
                    ? `С момента, как вы ушли смотреть, прошло около ${formatMinutes(elapsed)}.`
                    : 'Вы только что открывали страницу просмотра.'}
                {likelyFinished && ' Похоже, вы уже досмотрели до конца!'}
            </p>

            {currentItem.kind === 'movie' ? (
                <div className="return-options">
                    <button type="button" className={`button ${likelyFinished ? 'button-hot' : ''}`}
                        disabled={pending} onClick={openRating}>
                        <Icon name="check" size={18} /> Досмотрел — поставить оценку
                    </button>

                    <div className="return-minute">
                        <label className="field">
                            Остановился на минуте {currentItem.runtime ? `(из ${currentItem.runtime})` : ''}
                            <input inputMode="numeric" value={minuteInput} placeholder="45"
                                onChange={(event) => setMinuteInput(event.target.value.replace(/\D/g, '').slice(0, 4))} />
                        </label>
                        <button type="button" className="button button-outline" disabled={pending}
                            onClick={() => void saveMovieMinute()}>
                            {pending ? 'Сохраняем…' : 'Сохранить минуту'}
                        </button>
                    </div>
                </div>
            ) : (
                <div className="return-options">
                    <button type="button" className="button button-hot" disabled={pending}
                        onClick={() => void markNextEpisode()}>
                        <Icon name="plus" size={18} />
                        {seasonDone
                            ? `Начал ${(currentItem.season ?? 1) + 1} сезон (1 серия)`
                            : `Посмотрел ${episode + 1}-ю серию`}
                    </button>
                    <button type="button" className="button button-outline" disabled={pending} onClick={openRating}>
                        <Icon name="check" size={18} /> Досмотрел сериал — поставить оценку
                    </button>
                </div>
            )}

            {error && <p role="alert" className="field-error">{error}</p>}

            <div className="actions">
                <button type="button" className="button button-ghost" disabled={pending} onClick={dismiss}>
                    Просто заходил проверить
                </button>
            </div>
        </Dialog>
    )
}
