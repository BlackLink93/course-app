import { useEffect, useState } from 'react'
import { useSlow } from '../hooks/useSlow'
import { errorText } from '../lib/text'
import { getWatchProviders, tmdbImage } from '../services/catalog'
import type { WatchProvidersResult } from '../services/catalog'
import { useStore } from '../store/context'
import type { MediaItem } from '../types/media'

const offerLabels = {
    stream: 'Подписка / бесплатно',
    rent: 'Аренда',
    buy: 'Покупка',
} as const

// Показывает легальные онлайн-кинотеатры из TMDB (данные JustWatch).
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
        <section className="container section providers-box" aria-label="Где посмотреть легально">
            <div className="section-head">
                <h2>Где посмотреть легально</h2>
                <button type="button" className="button button-small button-ghost" onClick={onClose}>Скрыть</button>
            </div>
            {isDemo ? (
                <p className="hint">Поиск легальных онлайн-кинотеатров через TMDB / JustWatch доступен после входа.</p>
            ) : error ? (
                <p role="alert" className="hint">{error}</p>
            ) : data === null ? (
                <p role="status" className="hint">
                    {slow ? 'Сервер просыпается, это займёт около минуты…' : 'Проверяем онлайн-кинотеатры…'}
                </p>
            ) : data.providers.length === 0 ? (
                <p className="hint">
                    В базе TMDB / JustWatch сейчас нет данных о доступных площадках для этой записи.
                    Вы можете сохранить свою ссылку в редактировании или открыть видеофайл в «Кинозале».
                </p>
            ) : (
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
                    <div className="actions" style={{ marginTop: 14 }}>
                        {data.link && (
                            <a href={data.link} target="_blank" rel="noopener noreferrer" className="button button-small button-outline">
                                Открыть список площадок на TMDB ({data.region})
                            </a>
                        )}
                        <span className="hint">Данные о площадках: JustWatch через TMDB.</span>
                    </div>
                </>
            )}
        </section>
    )
}
