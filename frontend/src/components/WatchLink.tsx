import { kinopoiskSearchUrl, startWatchSession } from '../lib/watchSession'
import { useStore } from '../store/context'
import type { MediaItem } from '../types/media'
import { Icon } from './Icon'

type WatchLinkProps = {
    item: MediaItem
    className: string
    compact?: boolean
}

// Открывает фильм на Кинопоиске (или по сохранённой ссылке) в новой вкладке
// и запоминает время начала просмотра, чтобы при возвращении предложить сохранить результат.
export function WatchLink({ item, className, compact = false }: WatchLinkProps) {
    const { update } = useStore()
    const customUrl = item.watchUrl?.startsWith('https://') ? item.watchUrl : null
    const href = customUrl ?? kinopoiskSearchUrl(item.title, item.year)
    const label = customUrl ? 'Смотреть' : compact ? 'Кинопоиск' : 'Смотреть на Кинопоиске'

    function handleClick() {
        startWatchSession(item)
        // Если запись была в планах — сразу переводим в «Смотрю», чтобы она появилась в «Продолжить».
        if (item.status === 'planned') {
            void update(item.id, {
                status: 'watching',
                ...(item.kind === 'series'
                    ? { season: item.season ?? 1, episode: item.episode ?? 0 }
                    : { position: item.position ?? 0 }),
            }).catch(() => undefined)
        }
    }

    return (
        <a href={href} target="_blank" rel="noopener noreferrer"
            className={`button ${className}`} onClick={handleClick}>
            <Icon name="play" size={18} /> {label}
        </a>
    )
}
