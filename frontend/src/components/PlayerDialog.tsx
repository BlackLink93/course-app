import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { getPlayer, openPlayer, readPlayerMessage, useOpenPlayer } from '../lib/player'
import type { PlayerState } from '../lib/player'
import { formatMinutes } from '../lib/text'
import { startedMinutes } from '../lib/watchSession'
import { useStore } from '../store/context'
import type { MediaItem } from '../types/media'
import { Dialog } from './Dialog'
import { Icon } from './Icon'
import { WatchedDialog } from './WatchedDialog'

// Минуту сохраняем раз в минуту, на паузе, при сворачивании и при закрытии.
const autosaveMs = 60_000

// С какой минуты начать. Досмотренное почти до конца включаем сначала.
function resumeMinute({ status, position, runtime }: MediaItem): number {
    if (status === 'watched' || position === null) return 0
    return runtime !== null && position >= runtime * 0.95 ? 0 : position
}

// С какой минуты сохранять. Начатое — с первой, остальное — когда ясно, что человек не просто заглянул.
const minMinute = (item: MediaItem) => item.status === 'watching' ? 1 : startedMinutes

function PlayerDialog({ item, url, onClose, onWatched }: {
    item: MediaItem; url: string; onClose: () => void; onWatched: () => void
}) {
    const { update, notify } = useStore()
    // Начало запоминаем при открытии: сохранение минуты не должно перезапускать плеер.
    const [start, setStart] = useState(() => resumeMinute(item))
    const [saved, setSaved] = useState<number | null>(null)
    const [almostDone, setAlmostDone] = useState(false)
    const player = useMemo(() => getPlayer(url, start * 60), [url, start])
    const frame = useRef<HTMLIFrameElement>(null)
    const state = useRef<PlayerState>({ time: 0, duration: 0, paused: false, ended: false })
    const savedAt = useRef(0)
    const savedMinute = useRef(-1)
    // Серию отметили — её минута больше не нужна.
    const finished = useRef(false)
    const latest = useRef({ item, update, notify })
    useEffect(() => { latest.current = { item, update, notify } })

    const save = useCallback(async () => {
        const { item: media, update: change, notify: tell } = latest.current
        const minute = Math.min(Math.floor(state.current.time / 60), media.runtime ?? 1000, 1000)
        // Пересмотр прежнюю запись не меняет.
        if (finished.current || minute < minMinute(media) || minute === savedMinute.current || media.status === 'watched') return
        const previous = savedMinute.current
        savedMinute.current = minute
        savedAt.current = Date.now()
        try {
            await change(media.id, {
                position: minute,
                ...(media.status !== 'watching' && {
                    status: 'watching',
                    ...(media.kind === 'series' && { season: media.season ?? 1, episode: media.episode ?? 0 }),
                }),
            })
            setSaved(minute)
        } catch {
            savedMinute.current = previous
            if (previous === -1) tell('error', 'Не удалось сохранить минуту', 'Проверьте интернет.')
        }
    }, [])

    useEffect(() => {
        if (!player) return
        state.current = { time: 0, duration: 0, paused: false, ended: false }
        savedAt.current = Date.now()
        let answered = false

        function onMessage(event: MessageEvent) {
            // Слушаем только своё окно и только адрес выбранного сервиса.
            if (!player || event.origin !== player.origin || event.source !== frame.current?.contentWindow) return
            const next = readPlayerMessage(event.data, state.current)
            if (!next) return
            answered = true
            const stopped = (next.paused && !state.current.paused) || (next.ended && !state.current.ended)
            state.current = next
            if (next.ended || (next.duration > 60 && next.time / next.duration >= 0.9)) setAlmostDone(true)
            if (stopped || Date.now() - savedAt.current >= autosaveMs) void save()
        }
        const onHide = () => { if (document.visibilityState === 'hidden') void save() }

        window.addEventListener('message', onMessage)
        document.addEventListener('visibilitychange', onHide)
        // Плеер загружается не сразу, поэтому здороваемся, пока он не ответит.
        const timer = setInterval(() => {
            if (answered || player.hello === undefined) return clearInterval(timer)
            frame.current?.contentWindow?.postMessage(player.hello, player.origin)
        }, 1000)
        return () => {
            clearInterval(timer)
            window.removeEventListener('message', onMessage)
            document.removeEventListener('visibilitychange', onHide)
            void save()
        }
    }, [player, save])

    if (!player) return null

    async function markEpisode() {
        finished.current = true
        try {
            const next = (item.episode ?? 0) + 1
            await update(item.id, {
                season: item.season ?? 1, episode: next,
                ...(item.status !== 'watching' && item.status !== 'watched' && { status: 'watching' }),
            })
            notify('success', 'Серия отмечена', `«${item.title}»: ${item.season ?? 1} сезон, ${next} серия`)
            onClose()
        } catch {
            finished.current = false
            notify('error', 'Не удалось отметить серию', 'Попробуйте ещё раз.')
        }
    }

    function close() {
        const minute = Math.floor(state.current.time / 60)
        if (minute >= minMinute(item) && item.status !== 'watched') {
            notify('info', `Остановились на ${formatMinutes(minute)}`, 'В следующий раз продолжим с этого места')
        }
        onClose()
    }

    return (
        <Dialog title={item.title} wide onClose={close}>
            <div className="trailer-screen">
                {/* Сервис видит только домен сайта, без адреса страницы. YouTube без него видео не включает. */}
                <iframe key={player.src} ref={frame} src={player.src} title={`${item.title}: ${player.service}`}
                    allow="autoplay; encrypted-media; fullscreen; picture-in-picture" allowFullScreen
                    referrerPolicy="strict-origin-when-cross-origin"
                    sandbox={player.service === 'fixtyflux'
                        ? 'allow-scripts allow-same-origin allow-forms allow-presentation'
                        : undefined} />
            </div>

            <p className="hint" role="status">
                {saved !== null ? `Сохранено: ${formatMinutes(saved)}.`
                    : start > 0 ? `Продолжаем с ${formatMinutes(start)}.` : 'Минута сохранится сама.'}
                {almostDone && (item.kind === 'movie' ? ' Почти конец. Отметить как просмотренное?' : ' Почти конец. Отметить серию?')}
            </p>
            <div className="actions">
                {item.status !== 'watched' && item.kind === 'movie' && (
                    <button type="button" className={`button ${almostDone ? 'button-hot' : 'button-outline'}`} onClick={onWatched}>
                        <Icon name="check" size={18} /> Досмотрел
                    </button>
                )}
                {item.kind === 'series' && (item.seasonEpisodes === null || (item.episode ?? 0) < item.seasonEpisodes) && (
                    <button type="button" className={`button ${almostDone ? 'button-hot' : 'button-outline'}`}
                        onClick={() => void markEpisode()}>
                        <Icon name="check" size={18} /> Серия просмотрена
                    </button>
                )}
                {start > 0 && (
                    <button type="button" className="button button-outline" onClick={() => setStart(0)}>С начала</button>
                )}
                <a href={url} target="_blank" rel="noopener noreferrer" className="button button-outline">{player.service} ↗</a>
                <button type="button" className="button button-ghost" onClick={close}>Закрыть</button>
            </div>
        </Dialog>
    )
}

// Окошко с фильмом поверх любой страницы.
export function PlayerHost() {
    const { items } = useStore()
    const opened = useOpenPlayer()
    const [ratingId, setRatingId] = useState('')
    // Вышли из аккаунта — окно не должно открыться у следующего.
    useEffect(() => () => openPlayer(null), [])

    const rated = items.find((entry) => entry.id === ratingId)
    if (rated) return <WatchedDialog item={rated} onClose={() => setRatingId('')} />
    const item = opened && items.find((entry) => entry.id === opened.mediaId)
    if (!opened || !item) return null
    return (
        <PlayerDialog key={`${opened.mediaId} ${opened.url}`} item={item} url={opened.url}
            onClose={() => openPlayer(null)}
            onWatched={() => { openPlayer(null); setRatingId(item.id) }} />
    )
}
