import { useEffect, useRef, useState } from 'react'
import { countWatched, episodesPatch, getWatched, setSeason } from '../lib/episodes'
import { errorText, formatDate, plural, today } from '../lib/text'
import { getCatalogDetails, getSeasonEpisodes } from '../services/catalog'
import type { SeasonEpisode } from '../services/catalog'
import { useStore } from '../store/context'
import type { MediaItem, WatchedEpisodes } from '../types/media'
import { WatchedDialog } from './WatchedDialog'

type SeasonProps = {
    season: number
    total: number
    tmdbId: number | null
    watched: number[]
    initiallyOpen: boolean
    onChange: (list: number[]) => void
}

function Season({ season, total, tmdbId, watched, initiallyOpen, onChange }: SeasonProps) {
    const [open, setOpen] = useState(initiallyOpen)
    // Названия и даты загружаем, только когда сезон раскрыли. Без них остаются номера серий.
    const [details, setDetails] = useState<SeasonEpisode[]>([])

    useEffect(() => {
        if (!open || !tmdbId) return
        let active = true
        getSeasonEpisodes(tmdbId, season)
            .then((list) => { if (active) setDetails(list) })
            .catch(() => undefined)
        return () => { active = false }
    }, [open, tmdbId, season])

    const byNumber = new Map(details.map((entry) => [entry.episode, entry]))
    const last = Math.max(total, watched.at(-1) ?? 0)
    const day = today()
    const list = Array.from({ length: last }, (_, index) => {
        const entry = byNumber.get(index + 1)
        return { number: index + 1, name: entry?.name ?? '', date: entry?.date ?? null, soon: Boolean(entry?.date && entry.date > day) }
    })
    const out = list.filter((entry) => !entry.soon).map((entry) => entry.number)
    const done = out.length > 0 && out.every((number) => watched.includes(number))

    return (
        <details className="season" open={open} onToggle={(event) => setOpen(event.currentTarget.open)}>
            <summary>
                <b>{season} сезон</b>
                <span className="progress"><span style={{ width: `${last ? watched.length / last * 100 : 0}%` }} /></span>
                <span>{watched.length} из {last}</span>
            </summary>
            {open && (
                <>
                    <button type="button" className="link" onClick={() => onChange(done ? [] : [...watched, ...out])}>
                        {done ? 'Снять все отметки' : 'Отметить весь сезон'}
                    </button>
                    <ul className="episodes">
                        {list.map(({ number, name, date, soon }) => (
                            <li key={number}>
                                <label>
                                    <input type="checkbox" checked={watched.includes(number)}
                                        disabled={soon && !watched.includes(number)}
                                        onChange={(event) => onChange(event.target.checked
                                            ? [...watched, number] : watched.filter((value) => value !== number))} />
                                    <span>
                                        <b>{name ? `${number}. ${name}` : `Серия ${number}`}</b>
                                        {date && <small>{soon ? `Выйдет ${formatDate(date)}` : formatDate(date)}</small>}
                                    </span>
                                </label>
                            </li>
                        ))}
                    </ul>
                </>
            )}
        </details>
    )
}

// Галочки просмотренных серий по сезонам.
export function EpisodesBlock({ item }: { item: MediaItem }) {
    const { isDemo, update, notify } = useStore()
    const [counts, setCounts] = useState<Record<string, number>>({})
    // Отметка видна сразу, сохраняется в фоне. Быстрые нажатия подряд не теряются:
    // пока идёт запрос, помним последнее состояние и отправляем его следующим.
    const [draft, setDraft] = useState<WatchedEpisodes | null>(null)
    const waiting = useRef<WatchedEpisodes | null>(null)
    const saving = useRef(false)
    const [showWatched, setShowWatched] = useState(false)
    const tmdbId = isDemo ? null : item.tmdbId

    useEffect(() => {
        if (!tmdbId) return
        let active = true
        getCatalogDetails('series', tmdbId)
            .then(({ seasons }) => { if (active) setCounts(seasons) })
            .catch(() => undefined)
        return () => { active = false }
    }, [tmdbId])

    const watched = draft ?? getWatched(item)
    const current = item.season ?? 1
    const totals: Record<string, number> = { ...counts }
    if (item.seasonEpisodes) totals[current] ??= item.seasonEpisodes
    const seasons = [...new Set([...Object.keys(totals), ...Object.keys(watched)].map(Number))].sort((a, b) => a - b)
    const all = seasons.length > 0 && seasons.every((season) => (watched[season]?.length ?? 0) >= (totals[season] ?? 1))

    async function change(season: number, list: number[]) {
        const next = setSeason(waiting.current ?? watched, season, list)
        setDraft(next)
        waiting.current = next
        if (saving.current) return
        saving.current = true
        try {
            while (waiting.current) {
                const value: WatchedEpisodes = waiting.current
                await update(item.id, episodesPatch(item, value, totals))
                if (waiting.current === value) waiting.current = null
            }
        } catch (error: unknown) {
            waiting.current = null
            notify('error', 'Отметка не сохранилась', errorText(error, 'Попробуйте ещё раз.'))
        } finally {
            saving.current = false
            setDraft(null)
        }
    }

    return (
        <div className="episodes-block">
            <h2>Серии {countWatched(watched) > 0 && <span>просмотрено {plural(countWatched(watched), 'серия', 'серии', 'серий')}</span>}</h2>
            {seasons.length === 0 && (
                <p className="hint">
                    Число серий пока неизвестно. Укажите «Всего в сезоне» в редактировании или найдите сериал там в кинобазе.
                </p>
            )}
            {seasons.map((season) => (
                <Season key={season} season={season} total={totals[season] ?? 0} tmdbId={tmdbId}
                    watched={watched[season] ?? []} initiallyOpen={season === current && item.status === 'watching'}
                    onChange={(list) => void change(season, list)} />
            ))}
            {all && item.status === 'watching' && (
                <div className="episodes-done">
                    <span>Все серии отмечены.</span>
                    <button type="button" className="button button-small" onClick={() => setShowWatched(true)}>Оценить сериал</button>
                </div>
            )}
            {showWatched && <WatchedDialog item={item} onClose={() => setShowWatched(false)} />}
        </div>
    )
}
