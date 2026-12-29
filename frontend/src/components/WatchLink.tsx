import { Icon } from './Icon'

// Открывает фильм в онлайн-кинотеатре в новой вкладке.
// noreferrer: чужой сайт не узнает, откуда пришли.
export function WatchLink({ url, className }: { url: string | null; className: string }) {
    // База пропускает только https, здесь проверяем ещё раз на всякий случай.
    if (!url?.startsWith('https://')) return null
    return (
        <a href={url} target="_blank" rel="noopener noreferrer" className={`button ${className}`}>
            <Icon name="play" size={18} /> Смотреть
        </a>
    )
}
