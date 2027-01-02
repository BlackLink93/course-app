import { useState } from 'react'
import { Link } from 'react-router'
import { kinopoiskUrl } from '../lib/kinopoisk'
import { getPlayer, openPlayer } from '../lib/player'
import { startWatchSession } from '../lib/watchSession'
import { setWatchService, useWatchService, watchServices } from '../lib/watchService'
import { isSafeUrl } from '../lib/watchUrl'
import { sharedKey } from '../services/sharedLinks'
import { useStore } from '../store/context'
import type { MediaItem } from '../types/media'
import { Dialog } from './Dialog'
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

// «Смотреть» открывает свою ссылку, потом общую от владельца сайта, а без них — поиск фильма на выбранном сервисе.
// RUTUBE, VK Видео и YouTube открываются в окошке на сайте, остальное — в новой вкладке.
// Если сервис ещё не выбран, спрашиваем один раз.
export function WatchLink({ item, className }: LinkProps) {
    const handleClick = useStartWatching(item)
    const service = useWatchService()
    const [choosing, setChoosing] = useState(false)
    const { sharedLinks } = useStore()
    const own = isSafeUrl(item.watchUrl) ? item.watchUrl : null
    const shared = sharedLinks[sharedKey(item)] ?? null
    const link = own ?? (isSafeUrl(shared) ? shared : null)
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
                    <p>Сайт запомнит выбор и будет открывать поиск фильма на этом сервисе. Изменить можно в настройках.</p>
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
