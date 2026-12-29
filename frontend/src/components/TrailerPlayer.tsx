import { useEffect, useRef, useState } from 'react'
import { useSlow } from '../hooks/useSlow'
import { errorText } from '../lib/text'
import { getTrailer } from '../services/catalog'
import type { Trailer } from '../services/catalog'
import { useStore } from '../store/context'
import type { MediaItem } from '../types/media'
import { Icon } from './Icon'

// Экран с трейлером. YouTube загружается только после нажатия на кнопку «Трейлер».
export function TrailerPlayer({ item, onClose }: { item: MediaItem; onClose: () => void }) {
    const { isDemo } = useStore()
    const [trailer, setTrailer] = useState<Trailer | null | undefined>(isDemo ? null : undefined)
    const [error, setError] = useState('')
    const slow = useSlow(!isDemo && trailer === undefined && !error)
    const section = useRef<HTMLElement>(null)
    const { id } = item

    useEffect(() => {
        if (isDemo) return
        let active = true
        getTrailer(id)
            .then((found) => { if (active) setTrailer(found) })
            .catch((reason: unknown) => {
                if (active) setError(errorText(reason, 'Не удалось найти трейлер.'))
            })
        return () => { active = false }
    }, [id, isDemo])

    useEffect(() => { section.current?.scrollIntoView({ block: 'center' }) }, [])

    const search = `https://www.youtube.com/results?${new URLSearchParams({
        search_query: `${item.title} ${item.year} трейлер`,
    })}`

    return (
        <section ref={section} className="trailer" aria-label="Трейлер">
            <div className="container">
                <div className="trailer-head">
                    <h2>Трейлер{trailer && !trailer.russian && <span>на языке оригинала</span>}</h2>
                    <button type="button" className="button button-glass" onClick={onClose}>Закрыть</button>
                </div>
                <div className="trailer-screen">
                    {trailer ? (
                        // YouTube не включает видео, если не видит адрес сайта, поэтому
                        // передаём ему только домен, без страницы (referrerPolicy).
                        <iframe
                            src={`https://www.youtube-nocookie.com/embed/${trailer.key}?autoplay=1&rel=0&hl=ru`}
                            title={`Трейлер: ${item.title}`}
                            allow="autoplay; encrypted-media; fullscreen; picture-in-picture"
                            allowFullScreen
                            referrerPolicy="strict-origin-when-cross-origin"
                        />
                    ) : (
                        <div className="trailer-message" role="status">
                            {!error && trailer === undefined
                                ? <p>{slow ? 'Сервер просыпается, это займёт около минуты…' : 'Ищем трейлер…'}</p>
                                : <>
                                    <p>
                                        {isDemo
                                            ? 'В демо-режиме встроенный поиск трейлеров отключён — откройте его на YouTube.'
                                            : error || 'В кинобазе нет трейлера к этой записи.'}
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
