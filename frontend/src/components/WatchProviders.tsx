import { useEffect, useState } from 'react'
import { getWatchProviders, tmdbImage } from '../services/catalog'
import type { WatchProvidersResult } from '../services/catalog'
import { useStore } from '../store/context'
import type { MediaItem } from '../types/media'

const offerLabels = {
    stream: 'Подписка / бесплатно',
    rent: 'Аренда',
    buy: 'Покупка',
} as const

// Компактный блок официальных площадок TMDB/JustWatch — показывается тихо, только если площадки найдены.
function regionName(code: string): string {
    try {
        return new Intl.DisplayNames('ru', { type: 'region' }).of(code) ?? code
    } catch {
        return code
    }
}

export function WatchProviders({ item }: { item: MediaItem }) {
    const { isDemo } = useStore()
    const [data, setData] = useState<WatchProvidersResult | null>(null)

    useEffect(() => {
        if (isDemo) return
        let active = true
        getWatchProviders(item.id)
            .then((result) => { if (active) setData(result) })
            .catch(() => undefined)
        return () => { active = false }
    }, [item.id, isDemo])

    if (isDemo || !data || data.providers.length === 0) return null

    return (
        <div className="providers-inline" aria-label="Доступно в онлайн-кинотеатрах">
            <h2>Доступно в онлайн-кинотеатрах</h2>
            {data.region !== 'RU' && (
                <p className="hint">Для России данных нет, показана страна: {regionName(data.region)}.</p>
            )}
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
                <p className="hint" style={{ marginTop: 10 }}>
                    <a href={data.link} target="_blank" rel="noopener noreferrer">
                        Все площадки на TMDB ({data.region})
                    </a> · данные JustWatch
                </p>
            )}
        </div>
    )
}
