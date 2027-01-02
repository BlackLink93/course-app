import { useState } from 'react'
import { Link } from 'react-router'
import { kinopoiskUrl } from '../lib/kinopoisk'
import { getPlayer, openPlayer } from '../lib/player'
import { startWatchSession } from '../lib/watchSession'
import { setWatchService, useWatchService, watchServices } from '../lib/watchService'
import { isSafeUrl, resolveWatchUrl } from '../lib/watchUrl'
import { sharedKey } from '../services/sharedLinks'
import { useStore } from '../store/context'
import type { MediaItem } from '../types/media'
import { Dialog } from './Dialog'
import { Icon } from './Icon'

type LinkProps = { item: MediaItem; className: string }

// Точная страница фильма на Кинопоиске.
export function KinopoiskLink({ item, className }: LinkProps) {
    return (
        <a href={kinopoiskUrl(item)} target="_blank" rel="noopener noreferrer"
            className={`button ${className}`} onClick={() => startWatchSession(item)}>
            Кинопоиск ↗
        </a>
    )
}

// «Смотреть» открывает свою ссылку, потом общую от владельца сайта, а без них — поиск фильма на выбранном сервисе.
// RUTUBE, VK Видео и YouTube открываются в окошке на сайте, остальное — в новой вкладке.
// Если сервис ещё не выбран, спрашиваем один раз.
export function WatchLink({ item, className }: LinkProps) {
    // Запоминаем время ухода. В «Смотрю» запись перейдёт, когда человек вернётся и ответит, где остановился.
    const handleClick = () => startWatchSession(item)
    const service = useWatchService()
    const [choosing, setChoosing] = useState(false)
    const { isDemo, sharedLinks } = useStore()
    const own = isSafeUrl(item.watchUrl) ? item.watchUrl : null
    const shared = sharedLinks[sharedKey(item)] ?? null
    const auto = resolveWatchUrl(item)
    const link = own ?? (isSafeUrl(shared) ? shared : auto)

    const label = <><Icon name="play" size={18} /> Смотреть</>

    if (link && getPlayer(link)) {
        return (
            <button type="button" title="Откроется здесь, на сайте" className={`button ${className}`}
                onClick={() => openPlayer({ mediaId: item.id, url: link })}>
                {label}
            </button>
        )
    }
    if (link || service) {
        return (
            <a href={link ?? service?.url(item)} target="_blank" rel="noopener noreferrer"
                title={own ? 'Откроется ваша ссылка' : link ? 'Откроется ссылка на этот фильм' : `Откроется ${service?.name}`}
                className={`button ${className}`} onClick={handleClick}>
                {label}
            </a>
        )
    }
    return (
        <>
            <button type="button" className={`button ${className}`} onClick={() => setChoosing(true)}>{label}</button>
            {choosing && (
                <Dialog title="Где будете смотреть?" onClose={() => setChoosing(false)}>
                    <p>Сайт запомнит выбор и будет открывать поиск фильма на этом сервисе.{!isDemo && ' Изменить можно в настройках.'}</p>
                    <div className="actions">
                        {watchServices.map(({ id, name, url }) => (
                            <a key={id} href={url(item)} target="_blank" rel="noopener noreferrer"
                                className="button button-outline"
                                onClick={() => { handleClick(); setChoosing(false); setWatchService(id) }}>
                                {name}
                            </a>
                        ))}
                    </div>
                    <div className="actions">
                        <Link to={`/media/${item.id}/edit#media-watchUrl`} className="button button-ghost">Вставить свою ссылку</Link>
                        <button type="button" className="button button-ghost" onClick={() => setChoosing(false)}>Отмена</button>
                    </div>
                </Dialog>
            )}
        </>
    )
}
