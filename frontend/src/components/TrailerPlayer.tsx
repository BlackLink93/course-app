import { useEffect, useRef, useState } from 'react'
import { useSlow } from '../hooks/useSlow'
import { errorText } from '../lib/text'
import { getTrailer } from '../services/catalog'
import type { Trailer } from '../services/catalog'
import { useStore } from '../store/context'
import type { MediaItem } from '../types/media'
import { Icon } from './Icon'

const youtube = 'https://www.youtube-nocookie.com'

// Экран с трейлером. YouTube загружается только после нажатия на кнопку «Трейлер».
// Если YouTube сообщает, что видео недоступно, включаем следующий трейлер.
export function TrailerPlayer({ item, onClose }: { item: MediaItem; onClose: () => void }) {
    const { isDemo } = useStore()
    const [trailers, setTrailers] = useState<Trailer[] | undefined>(isDemo ? [] : undefined)
    const [index, setIndex] = useState(0)
    const [error, setError] = useState('')
    const slow = useSlow(!isDemo && trailers === undefined && !error)
    const section = useRef<HTMLElement>(null)
    const frame = useRef<HTMLIFrameElement>(null)
    const { id } = item
    const trailer = trailers?.[index]

    useEffect(() => {
        if (isDemo) return
        let active = true
        getTrailer(id)
            .then((found) => { if (active) setTrailers(found ? [found, ...(found.spare ?? [])] : []) })
            .catch((reason: unknown) => {
                if (active) setError(errorText(reason, 'Не удалось найти трейлер.'))
            })
        return () => { active = false }
    }, [id, isDemo])

    // О недоступном видео YouTube рассказывает сообщением onError, на которое нужно подписаться.
    useEffect(() => {
        if (!trailer) return
        let ready = false
        function onMessage(event: MessageEvent) {
            if (event.origin !== youtube || event.source !== frame.current?.contentWindow) return
            let message: { event?: string; info?: { videoData?: { isPlayable?: boolean } } | number | null } | null
            try { message = JSON.parse(String(event.data)) as typeof message } catch { return }
            if (message?.event === 'onReady') ready = true
            // Ошибка могла случиться раньше подписки, тогда о ней говорит isPlayable.
            const info = typeof message?.info === 'object' ? message.info : null
            if (message?.event === 'onError' || info?.videoData?.isPlayable === false) {
                window.removeEventListener('message', onMessage)
                setIndex((current) => current + 1)
            }
        }
        window.addEventListener('message', onMessage)
        // Плеер загружается не сразу, поэтому повторяем, пока он не ответит.
        const timer = setInterval(() => {
            const send = (message: object) => frame.current?.contentWindow?.postMessage(JSON.stringify({ id: 1, ...message }), youtube)
            send({ event: 'listening' })
            send({ event: 'command', func: 'addEventListener', args: ['onError'] })
            if (ready) clearInterval(timer)
        }, 500)
        return () => {
            clearInterval(timer)
            window.removeEventListener('message', onMessage)
        }
    }, [trailer])

    useEffect(() => { section.current?.scrollIntoView({ block: 'center' }) }, [])

    const search = `https://www.youtube.com/results?${new URLSearchParams({
        search_query: `${item.title} ${item.year} трейлер`,
    })}`

    return (
        <section ref={section} className="trailer" aria-label="Трейлер">
            <div className="container">
                <div className="trailer-head">
                    <h2>Трейлер{trailer && !trailer.russian && <span>на языке оригинала</span>}</h2>
                    <div className="actions">
                        {trailers && index + 1 < trailers.length && (
                            <button type="button" className="button button-glass" onClick={() => setIndex(index + 1)}>
                                Другой трейлер
                            </button>
                        )}
                        {trailer && (
                            <a href={search} target="_blank" rel="noopener noreferrer" className="button button-glass">
                                Искать на YouTube
                            </a>
                        )}
                        <button type="button" className="button button-glass" onClick={onClose}>Закрыть</button>
                    </div>
                </div>
                <div className="trailer-screen">
                    {trailer ? (
                        // YouTube не включает видео, если не видит адрес сайта, поэтому
                        // передаём ему только домен, без страницы (referrerPolicy).
                        <iframe
                            key={trailer.key}
                            ref={frame}
                            src={`${youtube}/embed/${trailer.key}?autoplay=1&rel=0&hl=ru&enablejsapi=1`}
                            title={`Трейлер: ${item.title}`}
                            allow="autoplay; encrypted-media; fullscreen; picture-in-picture"
                            allowFullScreen
                            referrerPolicy="strict-origin-when-cross-origin"
                        />
                    ) : (
                        <div className="trailer-message" role="status">
                            {!error && trailers === undefined
                                ? <p>{slow ? 'Сервер просыпается, это займёт около минуты…' : 'Ищем трейлер…'}</p>
                                : <>
                                    <p>
                                        {isDemo
                                            ? 'В демо-режиме встроенный поиск трейлеров отключён — откройте его на YouTube.'
                                            : error || (trailers?.length
                                                ? 'YouTube не показывает трейлеры, которые нашлись в кинобазе.'
                                                : 'В кинобазе нет трейлера к этой записи.')}
                                    </p>
                                    <a href={search} target="_blank" rel="noopener noreferrer" className="button button-light">
                                        <Icon name="search" size={18} /> Поискать на YouTube
                                    </a>
                                </>}
                        </div>
                    )}
                </div>
            </div>
        </section>
    )
}
