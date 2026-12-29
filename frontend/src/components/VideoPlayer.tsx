import { useEffect, useRef, useState } from 'react'
import videojs from 'video.js'
import 'video.js/dist/video-js.css'
import { useSlow } from '../hooks/useSlow'
import { supabase } from '../lib/supabase'

type Player = ReturnType<typeof videojs>

const apiBaseUrl = import.meta.env.VITE_API_BASE_URL

type StreamResponse =
    | { success: true; video_playback: { stream_url: string; mime_type: string } }
    | { success: false; message?: string }

export type VideoPlayerProps = {
    movieId: string
    poster?: string
    initialPosition?: number | null
    runtime?: number | null
    fallbackStreamUrl?: string | null
    onPauseMinute?: (seconds: number) => void
    onAlmostDone?: () => void
}

function guessMimeType(url: string): string {
    const clean = url.split('?')[0].toLowerCase()
    if (clean.endsWith('.mp4')) return 'video/mp4'
    if (clean.endsWith('.webm')) return 'video/webm'
    return 'application/x-mpegURL'
}

// Потоковый плеер на базе Video.js (HLS .m3u8 / MP4).
// Получает URL потока с backend GET /api/v1/stream-video?movie_id=...
export default function VideoPlayer({
    movieId,
    poster,
    initialPosition = null,
    fallbackStreamUrl = null,
    onPauseMinute,
    onAlmostDone,
}: VideoPlayerProps) {
    const containerRef = useRef<HTMLDivElement>(null)
    const playerRef = useRef<Player | null>(null)
    const onPauseRef = useRef(onPauseMinute)
    const onAlmostDoneRef = useRef(onAlmostDone)
    const almostDoneFiredRef = useRef(false)
    const [loading, setLoading] = useState(true)
    const [error, setError] = useState('')
    const slow = useSlow(loading && !error)

    useEffect(() => { onPauseRef.current = onPauseMinute }, [onPauseMinute])
    useEffect(() => { onAlmostDoneRef.current = onAlmostDone }, [onAlmostDone])

    useEffect(() => {
        let active = true
        almostDoneFiredRef.current = false

        async function resolvePlayback(): Promise<{ stream_url: string; mime_type: string }> {
            if (fallbackStreamUrl) {
                return { stream_url: fallbackStreamUrl, mime_type: guessMimeType(fallbackStreamUrl) }
            }
            const { data: sessionData } = await supabase.auth.getSession()
            const token = sessionData.session?.access_token
            if (!token) throw new Error('Сессия истекла. Войдите снова.')

            const response = await fetch(
                `${apiBaseUrl}/api/v1/stream-video?${new URLSearchParams({ movie_id: movieId })}`,
                { headers: { Authorization: `Bearer ${token}` } },
            )
            const payload = await response.json().catch(() => null) as StreamResponse | null
            if (!response.ok || !payload || !payload.success) {
                throw new Error(
                    (payload && !payload.success && payload.message) ||
                    `Не удалось получить поток (код ${response.status}).`,
                )
            }
            return payload.video_playback
        }

        async function init() {
            setLoading(true)
            setError('')
            try {
                const playback = await resolvePlayback()
                if (!active || !containerRef.current) return

                const videoEl = document.createElement('video-js')
                videoEl.className = 'video-js vjs-big-play-centered vjs-fluid'
                containerRef.current.innerHTML = ''
                containerRef.current.appendChild(videoEl)

                const player = videojs(videoEl, {
                    fluid: true,
                    autoplay: false,
                    controls: true,
                    preload: 'auto',
                    poster: poster || undefined,
                    sources: [{ src: playback.stream_url, type: playback.mime_type }],
                })
                playerRef.current = player

                player.on('loadedmetadata', () => {
                    const duration = player.duration()
                    if (initialPosition && initialPosition > 0 && typeof duration === 'number' && Number.isFinite(duration)) {
                        const target = initialPosition * 60
                        if (target < duration - 15) player.currentTime(target)
                    }
                })

                player.on('pause', () => {
                    const current = player.currentTime()
                    if (typeof current === 'number') onPauseRef.current?.(current)
                })

                player.on('timeupdate', () => {
                    if (almostDoneFiredRef.current) return
                    const duration = player.duration()
                    const current = player.currentTime()
                    if (typeof duration === 'number' && typeof current === 'number' &&
                        duration > 60 && current / duration >= 0.9) {
                        almostDoneFiredRef.current = true
                        onAlmostDoneRef.current?.()
                    }
                })

                player.on('error', () => {
                    if (active) {
                        setError('Не удалось воспроизвести поток. Проверьте ссылку (HLS .m3u8 / MP4) и CORS источника.')
                    }
                })

                setLoading(false)
            } catch (err: unknown) {
                if (!active) return
                setLoading(false)
                setError(err instanceof Error && err.message ? err.message : 'Не удалось загрузить видеопоток.')
            }
        }

        void init()

        return () => {
            active = false
            const player = playerRef.current
            if (player) {
                const current = player.currentTime()
                if (typeof current === 'number') onPauseRef.current?.(current)
                if (!player.isDisposed()) player.dispose()
                playerRef.current = null
            }
        }
    }, [movieId, poster, initialPosition, fallbackStreamUrl])

    if (error) {
        return (
            <div className="trailer-message" role="alert">
                <p>{error}</p>
            </div>
        )
    }

    return (
        <div className="video-container">
            {loading && (
                <div className="trailer-message" role="status">
                    <p>{slow ? 'Сервер просыпается, это может занять около минуты…' : 'Загружаем видеопоток…'}</p>
                </div>
            )}
            <div ref={containerRef} hidden={loading} />
        </div>
    )
}
