import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { extractKinopoiskId, kinopoiskUrl } from '../lib/kinopoisk'
import { errorText, formatMinutes } from '../lib/text'
import { startWatchSession } from '../lib/watchSession'
import { getWatchSource, normalizeUrl, playableServices } from '../lib/watchSource'
import { useStore } from '../store/context'
import type { MediaItem } from '../types/media'
import { Icon } from './Icon'
import { WatchedDialog } from './WatchedDialog'

const autosaveMs = 5 * 60 * 1000

// Конвертирует SRT-субтитры в WebVTT прямо в браузере.
function srtToVtt(text: string): string {
    const clean = text.replace(/^\uFEFF/, '').trim()
    if (clean.startsWith('WEBVTT')) return clean
    return `WEBVTT\n\n${clean.replace(/(\d{2}:\d{2}:\d{2}),(\d{3})/g, '$1.$2')}`
}

type VideoProps = {
    src: string
    subtitles: string | null
    startMinute: number
    onMinute: (minute: number) => void
    onAlmostDone: () => void
    onError: () => void
}

// Обычный плеер браузера: файл с устройства или прямая ссылка на видео.
function Video({ src, subtitles, startMinute, onMinute, onAlmostDone, onError }: VideoProps) {
    const video = useRef<HTMLVideoElement>(null)
    // Начальную минуту берём один раз: сохранение не должно двигать фильм.
    const [start] = useState(startMinute)
    const savedAt = useRef(0)
    const minuteRef = useRef(onMinute)
    useEffect(() => { minuteRef.current = onMinute }, [onMinute])

    const save = useCallback(() => {
        const seconds = video.current?.currentTime ?? 0
        if (seconds < 30) return
        savedAt.current = Date.now()
        minuteRef.current(Math.floor(seconds / 60))
    }, [])

    // Вкладку свернули или закрывают — минута не потеряется.
    useEffect(() => {
        const onHide = () => { if (document.visibilityState === 'hidden') save() }
        document.addEventListener('visibilitychange', onHide)
        return () => document.removeEventListener('visibilitychange', onHide)
    }, [save])

    return (
        <video ref={video} src={src} controls autoPlay playsInline onPause={save} onError={onError}
            onLoadedMetadata={(event) => {
                savedAt.current = Date.now()
                const target = start * 60
                if (target > 0 && target < event.currentTarget.duration - 15) event.currentTarget.currentTime = target
            }}
            onTimeUpdate={(event) => {
                const { currentTime, duration } = event.currentTarget
                if (Date.now() - savedAt.current >= autosaveMs) save()
                if (duration > 60 && currentTime / duration >= 0.9) onAlmostDone()
            }}>
            {subtitles && <track kind="subtitles" src={subtitles} srcLang="ru" label="Субтитры" default />}
        </video>
    )
}

// Кинозал. Показывает фильм по ссылке или файл с устройства. Файл никуда не загружается.
export function Cinema({ item, onClose }: { item: MediaItem; onClose: () => void }) {
    const { update, notify } = useStore()
    const [file, setFile] = useState<File | null>(null)
    const [subtitles, setSubtitles] = useState<string | null>(null)
    const [editing, setEditing] = useState(false)
    const [link, setLink] = useState('')
    const [linkError, setLinkError] = useState('')
    const [pending, setPending] = useState(false)
    const [failed, setFailed] = useState(false)
    const [attempt, setAttempt] = useState(0)
    const [almostDone, setAlmostDone] = useState(false)
    const [showWatched, setShowWatched] = useState(false)
    const section = useRef<HTMLElement>(null)
    const fileInput = useRef<HTMLInputElement>(null)
    const subtitlesInput = useRef<HTMLInputElement>(null)
    const lastSaved = useRef(item.position ?? -1)

    // Минуту для плеера сервиса тоже фиксируем при открытии, иначе он перезапустится.
    const [startMinute] = useState(item.position ?? 0)
    const source = useMemo(() => getWatchSource(item.watchUrl, startMinute), [item.watchUrl, startMinute])
    const fileUrl = useMemo(() => file ? URL.createObjectURL(file) : null, [file])
    const videoSrc = fileUrl ?? (source?.type === 'file' ? source.src : null)
    const showForm = !file && (editing || !source)

    useEffect(() => () => { if (fileUrl) URL.revokeObjectURL(fileUrl) }, [fileUrl])
    useEffect(() => () => { if (subtitles) URL.revokeObjectURL(subtitles) }, [subtitles])
    useEffect(() => {
        // Ждём кадр: при переходе с главной сайт сначала прокручивается наверх.
        const frame = requestAnimationFrame(() => section.current?.scrollIntoView({ block: 'center' }))
        return () => cancelAnimationFrame(frame)
    }, [])

    // Плеер сервиса не сообщает минуту, поэтому «Смотрю» ставим сразу при открытии.
    const startsWatching = source?.type === 'frame' && !showForm && !file && item.status === 'planned'
    useEffect(() => {
        if (!startsWatching) return
        void update(item.id, {
            status: 'watching',
            ...(item.kind === 'series' ? { season: item.season ?? 1, episode: item.episode ?? 0 } : { position: item.position ?? 0 }),
        }).catch(() => undefined)
        // Нужен только сам момент открытия.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [startsWatching])

    async function saveMinute(value: number) {
        if (item.kind !== 'movie') return
        const minute = Math.min(value, item.runtime ?? 1000)
        if (minute === lastSaved.current) return
        lastSaved.current = minute
        try {
            await update(item.id, {
                position: minute,
                ...(item.status === 'planned' && { status: 'watching' }),
            })
        } catch (error: unknown) {
            notify('error', 'Не удалось сохранить минуту', errorText(error, ''))
        }
    }

    async function saveLink(event: FormEvent) {
        event.preventDefault()
        if (pending) return
        const url = normalizeUrl(link)
        if (!url) return setLinkError('Скопируйте адрес целиком, он начинается с https://')
        const kinopoiskId = extractKinopoiskId(url)
        setPending(true)
        setLinkError('')
        try {
            if (kinopoiskId) {
                await update(item.id, { sourceId: kinopoiskId })
                setLinkError('Кинопоиск не показывает фильмы на других сайтах. Ссылку сохранили для кнопки «Кинопоиск».')
            } else {
                await update(item.id, { watchUrl: url })
                setEditing(false)
                setFailed(false)
                setLink('')
            }
        } catch (error: unknown) {
            setLinkError(errorText(error, 'Не удалось сохранить ссылку.'))
        } finally {
            setPending(false)
        }
    }

    function choose(next: File | undefined) {
        if (!next) return
        setFile(next)
        setFailed(false)
        setAlmostDone(false)
        setSubtitles(null)
    }

    async function chooseSubtitles(next: File | undefined) {
        if (!next) return
        const text = srtToVtt(await next.text())
        setSubtitles(URL.createObjectURL(new Blob([text], { type: 'text/vtt;charset=utf-8' })))
        notify('success', 'Субтитры подключены', next.name)
    }

    const fileButton = (
        <button type="button" className="button button-small button-glass" onClick={() => fileInput.current?.click()}>
            <Icon name="video" size={16} /> {file ? 'Другой файл' : 'Файл с устройства'}
        </button>
    )
    const otherLink = (
        <button type="button" className="button button-small button-glass"
            onClick={() => { setFile(null); setFailed(false); setLinkError(''); setLink(item.watchUrl ?? ''); setEditing(true) }}>
            Другая ссылка
        </button>
    )

    return (
        <section ref={section} className="trailer cinema" aria-label="Кинозал">
            <div className="container">
                <div className="trailer-head">
                    <h2>
                        Кинозал
                        {item.kind === 'movie' && item.position !== null && item.position > 0 && (
                            <span>сохранено на {formatMinutes(item.position)}</span>
                        )}
                    </h2>
                    <div className="actions">
                        <input ref={fileInput} type="file" accept="video/*,.mp4,.webm,.mkv,.mov" hidden
                            onChange={(event) => { choose(event.target.files?.[0]); event.target.value = '' }} />
                        <input ref={subtitlesInput} type="file" accept=".vtt,.srt,text/vtt" hidden
                            onChange={(event) => { void chooseSubtitles(event.target.files?.[0]); event.target.value = '' }} />
                        {!showForm && otherLink}
                        {!showForm && fileButton}
                        {file && (
                            <button type="button" className="button button-small button-glass"
                                onClick={() => subtitlesInput.current?.click()}>
                                Субтитры
                            </button>
                        )}
                        <button type="button" className="button button-small button-glass" onClick={onClose}>Закрыть</button>
                    </div>
                </div>

                <div className="trailer-screen">
                    {showForm ? (
                        <div className="trailer-message">
                            <form className="cinema-form" noValidate onSubmit={(event) => void saveLink(event)}>
                                <label className="field">
                                    Вставьте ссылку на фильм
                                    <input type="url" inputMode="url" autoFocus value={link} placeholder="https://"
                                        aria-invalid={linkError ? true : undefined}
                                        onChange={(event) => setLink(event.target.value)} />
                                </label>
                                <button type="submit" className="button button-hot" disabled={pending}>
                                    <Icon name="play" size={18} /> {pending ? 'Открываем…' : 'Смотреть'}
                                </button>
                            </form>
                            {linkError && <p role="alert">{linkError}</p>}
                            <p className="hint">
                                Прямо здесь открываются {playableServices} и прямые ссылки на видео (.mp4, .webm, .m3u8).
                            </p>
                            <div className="actions">
                                {fileButton}
                                {editing && source && (
                                    <button type="button" className="button button-small button-glass"
                                        onClick={() => setEditing(false)}>Отмена</button>
                                )}
                            </div>
                        </div>
                    ) : failed ? (
                        <div className="trailer-message" role="alert">
                            <p>
                                {file
                                    ? 'Браузер не смог открыть этот файл. Обычно подходят MP4 и WebM, а MKV и AVI — нет.'
                                    : 'Видео по ссылке не открылось. Возможно, ссылка устарела, сайт её не отдаёт или браузер не знает этот формат.'}
                            </p>
                            <div className="actions">
                                {!file && (
                                    <button type="button" className="button button-light"
                                        onClick={() => { setFailed(false); setAttempt(attempt + 1) }}>Повторить</button>
                                )}
                                {otherLink}
                                {fileButton}
                            </div>
                        </div>
                    ) : videoSrc ? (
                        <Video key={`${videoSrc}-${attempt}`} src={videoSrc} subtitles={subtitles}
                            startMinute={item.kind === 'movie' ? item.position ?? 0 : 0}
                            onMinute={(minute) => void saveMinute(minute)}
                            onAlmostDone={() => setAlmostDone(true)} onError={() => setFailed(true)} />
                    ) : source?.type === 'frame' ? (
                        // Сервис видит только домен сайта, без адреса страницы (referrerPolicy).
                        // YouTube без него видео не включает.
                        <iframe src={source.src} title={`${item.title}: ${source.service}`}
                            allow="autoplay; encrypted-media; fullscreen; picture-in-picture" allowFullScreen
                            referrerPolicy="strict-origin-when-cross-origin" />
                    ) : source && (
                        <div className="trailer-message">
                            <p>
                                <b>{source.type === 'site' && source.host}</b> не показывает фильмы на других сайтах.
                                Откройте его в новой вкладке, а когда вернётесь, отметьте, где остановились.
                            </p>
                            <div className="actions">
                                <a href={source.src} target="_blank" rel="noopener noreferrer"
                                    className="button button-hot" onClick={() => startWatchSession(item)}>Открыть ↗</a>
                                <a href={kinopoiskUrl(item)} target="_blank" rel="noopener noreferrer"
                                    className="button button-glass">Кинопоиск ↗</a>
                            </div>
                        </div>
                    )}
                </div>

                {source?.type === 'frame' && !file && !showForm && item.kind === 'movie' && (
                    <p className="hint cinema-note">
                        {source.service} не сообщает сайту минуту. Отметьте её сами кнопкой «Минута» выше.
                    </p>
                )}
                {almostDone && item.status !== 'watched' && (
                    <div className="cinema-done-bar">
                        <span>Почти конец. Отметить как просмотренное?</span>
                        <button type="button" className="button button-small button-hot" onClick={() => setShowWatched(true)}>
                            <Icon name="check" size={16} /> Досмотрел
                        </button>
                    </div>
                )}
            </div>
            {showWatched && <WatchedDialog item={item} onClose={() => { setShowWatched(false); onClose() }} />}
        </section>
    )
}
