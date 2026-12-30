import { Link } from 'react-router'
import { kinopoiskUrl } from '../lib/kinopoisk'
import { startWatchSession } from '../lib/watchSession'
import { getWatchSource } from '../lib/watchSource'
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

// Одна кнопка «Смотреть»: своя ссылка открывается в кинозале или на своём сайте,
// а без неё — страница Кинопоиска.
export function WatchLink({ item, className }: LinkProps) {
    const handleClick = useStartWatching(item)
    const source = getWatchSource(item.watchUrl)
    if (!source) return <KinopoiskLink item={item} className={className} />
    if (source.type === 'site') {
        return (
            <a href={source.src} target="_blank" rel="noopener noreferrer"
                className={`button ${className}`} onClick={handleClick}>
                Смотреть ↗
            </a>
        )
    }
    return (
        <Link to={`/media/${item.id}`} state={{ cinema: item.id }} className={`button ${className}`}>
            <Icon name="play" size={18} /> Смотреть
        </Link>
    )
}
