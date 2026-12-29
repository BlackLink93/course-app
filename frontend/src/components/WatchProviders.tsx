import { useEffect, useState } from 'react'
import { useSlow } from '../hooks/useSlow'
import { errorText } from '../lib/text'
import { getWatchProviders, tmdbImage } from '../services/catalog'
import type { WatchProvidersResult } from '../services/catalog'
import { useStore } from '../store/context'
import type { MediaItem } from '../types/media'
import { WatchLink } from './WatchLink'

const offerLabels = {
    stream: 'Подписка / бесплатно',
    rent: 'Аренда',
    buy: 'Покупка',
} as const

// Показывает быстрый переход на Кинопоиск и официальные площадки из TMDB / JustWatch.
export function WatchProviders({ item, onClose }: { item: MediaItem; onClose: () => void }) {
    const { isDemo } = useStore()
    const [data, setData] = useState<WatchProvidersResult | null>(null)
    const [error, setError] = useState('')
    const slow = useSlow(!isDemo && data === null && !error)

    useEffect(() => {
        if (isDemo) return
        let active = true
        getWatchProviders(item.id)
            .then((result) => { if (active) setData(result) })
            .catch((reason: unknown) => {
                if (active) setError(errorText(reason, 'Не удалось проверить площадки просмотра.'))
            })
        return () => { active = false }
    }, [item.id, isDemo])

    return (
        <section className="container section providers-box" aria-label="Где посмотреть">
            <div className="section-head">
                <h2>Где посмотреть</h2>
                <button type="button" className="button button-small button-ghost" onClick={onClose}>Скрыть</button>
            </div>

            <div className="actions" style={{ marginBottom: 16 }}>
                <WatchLink item={item} className="button-hot" />
                <span className="hint">После возвращения на вкладку сайт сам предложит сохранить минуту, серию или оценку.</span>
            </div>

            {!isDemo && (
                error ? (
                    <p role="alert" className="hint">{error}</p>
                ) : data === null ? (
                    <p role="status" className="hint">
                        {slow ? 'Сервер просыпается, это займёт около минуты…' : 'Проверяем доступность в TMDB…'}
                    </p>
                ) : data.providers.length > 0 ? (
                    <>
                        <ul className="providers-list">
                            {data.providers.map((provider) => (
                                <li key={provider.id} className="provider-chip">
                                    {provider.logo && (
                                        <img src={tmdbImage(provider.logo, 'w92')} alt="" width={32} height={32} loading="lazy" />
                                    )}
                                    <div>
                                        <b>{provider.name}</b>
                                        <span className="hint">{offerLabels[provider.type]}</span>
                                    </div>
                                </li>
                            ))}
                        </ul>
                        {data.link && (
                            <p className="hint" style={{ marginTop: 12 }}>
                                <a href={data.link} target="_blank" rel="noopener noreferrer">
                                    Все площадки на TMDB ({data.region})
                                </a> · данные JustWatch
                            </p>
                        )}
                    </>
                ) : null
            )}
        </section>
    )
}
