import { Link } from 'react-router'
import { kinopoiskUrl } from '../lib/kinopoisk'
import { startWatchSession } from '../lib/watchSession'
import { isSafeUrl } from '../lib/watchUrl'
import { useStore } from '../store/context'
import type { MediaItem } from '../types/media'
import { Icon } from './Icon'

type LinkProps = { item: MediaItem; className: string }

// Запоминает время ухода, чтобы при возвращении предложить сохранить результат.
// Запись из планов сразу переводит в «Смотрю», чтобы она появилась в «Продолжить».
function useStartWatching(item: MediaItem) {
    const { update } = useStore()
    return () => {
        startWatchSession(item)
        if (item.status !== 'planned') return
        void update(item.id, {
            status: 'watching',
            ...(item.kind === 'series'
                ? { season: item.season ?? 1, episode: item.episode ?? 0 }
                : { position: item.position ?? 0 }),
        }).catch(() => undefined)
    }
}

// Точная страница фильма на Кинопоиске.
export function KinopoiskLink({ item, className }: LinkProps) {
    const handleClick = useStartWatching(item)
    return (
        <a href={kinopoiskUrl(item)} target="_blank" rel="noopener noreferrer"
            className={`button ${className}`} onClick={handleClick}>
            Кинопоиск ↗
        </a>
    )
}

// «Смотреть» открывает вставленную ссылку в новой вкладке. Если ссылки нет,
// на странице фильма предлагаем её добавить, а в карточках ведём на Кинопоиск.
export function WatchLink({ item, className, canAdd = false }: LinkProps & { canAdd?: boolean }) {
    const handleClick = useStartWatching(item)
    if (isSafeUrl(item.watchUrl)) {
        return (
            <a href={item.watchUrl} target="_blank" rel="noopener noreferrer"
                className={`button ${className}`} onClick={handleClick}>
                <Icon name="play" size={18} /> Смотреть
            </a>
        )
    }
    if (!canAdd) return <KinopoiskLink item={item} className={className} />
    return (
        <Link to={`/media/${item.id}/edit#media-watchUrl`} className={`button ${className}`}>
            <Icon name="plus" size={18} /> Ссылка для просмотра
        </Link>
    )
}
