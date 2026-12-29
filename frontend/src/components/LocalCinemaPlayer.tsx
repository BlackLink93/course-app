import { useEffect, useMemo, useRef, useState } from 'react'
import { errorText, formatMinutes } from '../lib/text'
import { useStore } from '../store/context'
import type { MediaItem } from '../types/media'
import { Icon } from './Icon'
import { WatchedDialog } from './WatchedDialog'

// Извлекает YouTube video id, если в watchUrl вставлена официальная ссылка YouTube.
function extractYoutubeId(url: string | null): string | null {
    if (!url) return null
    try {
        const parsed = new URL(url)
        if (parsed.hostname === 'youtu.be') {
            const id = parsed.pathname.slice(1)
            return /^[A-Za-z0-9_-]{6,20}$/.test(id) ? id : null
        }
        if (parsed.hostname.endsWith('youtube.com')) {
            const id = parsed.searchParams.get('v') ?? parsed.pathname.match(/^\/embed\/([A-Za-z0-9_-]{6,20})/)?.[1] ?? ''
            return /^[A-Za-z0-9_-]{6,20}$/.test(id) ? id : null
        }
    } catch {
        return null
    }
    return null
}

// Конвертирует SRT-субтитры в WebVTT прямо в браузере.
function srtToVtt(text: string): string {
    const clean = text.replace(/^\uFEFF/, '').trim()
    if (clean.startsWith('WEBVTT')) return clean
    return `WEBVTT\n\n${clean.replace(/(\d{2}:\d{2}:\d{2}),(\d{3})/g, '$1.$2')}`
}

// Встроенный кинозал: воспроизведение своего локального видеофайла (без загрузки на сервер)
// с автосохранением минуты остановки, либо официального YouTube-видео из watchUrl.
export function LocalCinemaPlayer({ item, onClose }: { item: MediaItem; onClose: () => void }) {
    const { update, notify } = useStore()
    const [file, setFile] = useState<File | null>(null)
    const [subUrl, setSubUrl] = useState<string | null>(null)
    const [savedMinute, setSavedMinute] = useState<number | null>(item.position)
    const [almostDone, setAlmostDone] = useState(false)
    const [playError, setPlayError] = useState(false)
    const [showWatched, setShowWatched] = useState(false)
    const videoRef = useRef<HTMLVideoElement>(null)
    const sectionRef = useRef<HTMLElement>(null)
    const fileInputRef = useRef<HTMLInputElement>(null)
    const subInputRef = useRef<HTMLInputElement>(null)
    const lastSavedRef = useRef<number>(item.position ?? -1)

    const youtubeId = useMemo(() => extractYoutubeId(item.watchUrl), [item.watchUrl])
    const videoUrl = useMemo(() => (file ? URL.createObjectURL(file) : null), [file])

    useEffect(() => () => { if (videoUrl) URL.revokeObjectURL(videoUrl) }, [videoUrl])
    useEffect(() => () => { if (subUrl) URL.revokeObjectURL(subUrl) }, [subUrl])
    useEffect(() => { sectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }) }, [])

    async function syncPosition(seconds: number) {
        if (item.kind !== 'movie' || !Number.isFinite(seconds) || seconds < 30) return
        const minute = Math.min(Math.floor(seconds / 60), item.runtime ?? 1000)
        if (minute === lastSavedRef.current) return
        lastSavedRef.current = minute
        setSavedMinute(minute)
        try {
            const patch = item.status === 'planned'
                ? { status: 'watching' as const, position: minute }
                : { position: minute }
            await update(item.id, patch)
        } catch (err: unknown) {
            notify('error', 'Не удалось сохранить минуту', errorText(err, ''))
        }
    }

    async function handleSubtitles(subFile: File | undefined) {
        if (!subFile) return
        const raw = await subFile.text()
        const vtt = srtToVtt(raw)
        const blob = new Blob([vtt], { type: 'text/vtt;charset=utf-8' })
        setSubUrl((prev) => {
            if (prev) URL.revokeObjectURL(prev)
            return URL.createObjectURL(blob)
        })
        notify('success', 'Субтитры подключены', subFile.name)
    }

    function handleLoadedMetadata() {
        const video = videoRef.current
        if (!video) return
        if (item.kind === 'movie' && item.position && item.position > 0) {
            const targetSec = item.position * 60
            if (targetSec < video.duration - 15) {
                video.currentTime = targetSec
            }
        }
    }

    function handleClose() {
        if (videoRef.current) {
            void syncPosition(videoRef.current.currentTime)
        }
        onClose()
    }

    return (
        <section ref={sectionRef} className="trailer cinema-hall" aria-label="Кинозал">
            <div className="container">
                <div className="trailer-head">
                    <h2>
                        Кинозал: {item.title}
                        {savedMinute !== null && savedMinute > 0 && item.kind === 'movie' && (
                            <span>сохранено на {formatMinutes(savedMinute)}</span>
                        )}
                    </h2>
                    <div className="actions">
                        <input ref={fileInputRef} type="file" accept="video/*,.mp4,.webm,.mkv,.mov" hidden
                            onChange={(event) => {
                                const picked = event.target.files?.[0]
                                if (picked) { setPlayError(false); setAlmostDone(false); setFile(picked) }
                                event.target.value = ''
                            }} />
                        <input ref={subInputRef} type="file" accept=".vtt,.srt,text/vtt" hidden
                            onChange={(event) => {
                                void handleSubtitles(event.target.files?.[0])
                                event.target.value = ''
                            }} />
                        <button type="button" className="button button-small button-glass"
                            onClick={() => fileInputRef.current?.click()}>
                            <Icon name="video" size={16} /> {file ? 'Другой файл' : 'Выбрать видеофайл'}
                        </button>
                        {file && (
                            <button type="button" className="button button-small button-glass"
                                onClick={() => subInputRef.current?.click()}>
                                Субтитры (.vtt/.srt)
                            </button>
                        )}
                        <button type="button" className="button button-small button-glass" onClick={handleClose}>
                            Закрыть
                        </button>
                    </div>
                </div>

                <div className="trailer-screen">
                    {videoUrl ? (
                        <video ref={videoRef} src={videoUrl} controls autoPlay
                            onLoadedMetadata={handleLoadedMetadata}
                            onError={() => setPlayError(true)}
                            onTimeUpdate={(event) => {
                                const v = event.currentTarget
                                // Каждые 5 минут сохраняем позицию: вкладку могут просто закрыть.
                                if (!v.paused && Math.abs(Math.floor(v.currentTime / 60) - lastSavedRef.current) >= 5) {
                                    void syncPosition(v.currentTime)
                                }
                                if (!almostDone && v.duration > 60 && v.currentTime / v.duration >= 0.9) {
                                    setAlmostDone(true)
                                }
                            }}
                            onPause={(event) => void syncPosition(event.currentTarget.currentTime)}>
                            {subUrl && <track kind="subtitles" src={subUrl} srcLang="ru" label="Субтитры" default />}
                        </video>
                    ) : youtubeId ? (
                        <iframe
                            src={`https://www.youtube-nocookie.com/embed/${youtubeId}?rel=0&hl=ru`}
                            title={item.title}
                            allow="autoplay; encrypted-media; fullscreen; picture-in-picture"
                            allowFullScreen
                            referrerPolicy="strict-origin-when-cross-origin"
                        />
                    ) : (
                        <div className="trailer-message">
                            <Icon name="video" size={44} />
                            <p>
                                Выберите видеофайл на вашем устройстве — он проиграется прямо здесь без загрузки в интернет,
                                а минута остановки автоматически сохранится в каталоге.
                            </p>
                            <div className="actions">
                                <button type="button" className="button button-light"
                                    onClick={() => fileInputRef.current?.click()}>
                                    <Icon name="play" size={18} /> Открыть файл с устройства
                                </button>
                                {item.watchUrl && (
                                    <a href={item.watchUrl} target="_blank" rel="noopener noreferrer"
                                        className="button button-glass">
                                        Открыть внешнюю ссылку
                                    </a>
                                )}
                            </div>
                            <p className="hint">
                                Поддерживаются MP4, WebM и субтитры VTT/SRT. Также можно вставить ссылку YouTube в поле «Где смотреть».
                            </p>
                        </div>
                    )}
                </div>
                {playError && (
                    <p role="alert" className="field-error">
                        Браузер не смог открыть этот файл. Лучше всего подходит MP4 (H.264 + AAC).
                        MKV и AVI часто не поддерживаются — их можно открыть в VLC.
                    </p>
                )}
                {almostDone && item.status !== 'watched' && (
                    <div className="cinema-done-bar">
                        <span>Фильм подходит к концу — отметить как просмотренный?</span>
                        <button type="button" className="button button-small button-hot"
                            onClick={() => setShowWatched(true)}>
                            <Icon name="check" size={16} /> Досмотрел и оценить
                        </button>
                    </div>
                )}
            </div>
            {showWatched && <WatchedDialog item={item} onClose={() => { setShowWatched(false); onClose() }} />}
        </section>
    )
}
