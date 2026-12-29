import { useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { Icon } from '../components/Icon'
import { Poster } from '../components/Poster'
import { errorText, formatMinutes, kindLabels, plural } from '../lib/text'
import { useStore } from '../store/context'
import type { MediaItem } from '../types/media'

const times = [
    { value: 0, label: 'Сколько угодно' },
    { value: 45, label: 'До 45 минут' },
    { value: 100, label: 'До 1 ч 40 мин' },
    { value: 150, label: 'До 2 ч 30 мин' },
]

function pickRandom(items: MediaItem[]): MediaItem | null {
    return items[Math.floor(Math.random() * items.length)] ?? null
}

function shuffle<T>(items: T[]): T[] {
    const copy = [...items]
    for (let i = copy.length - 1; i > 0; i -= 1) {
        const j = Math.floor(Math.random() * (i + 1))
        ;[copy[i], copy[j]] = [copy[j], copy[i]]
    }
    return copy
}

type Mode = 'random' | 'tournament'

type TournamentState = {
    pool: MediaItem[]
    round: number
    totalRounds: number
}

// Выбирает случайный фильм или запускает мини-турнир «1 на 1» из «Буду смотреть».
export function TonightPage() {
    const { items, genres, collections, update, notify } = useStore()
    const navigate = useNavigate()
    const [mode, setMode] = useState<Mode>('random')
    const [kind, setKind] = useState('')
    const [genre, setGenre] = useState('')
    const [collectionId, setCollectionId] = useState('')
    const [time, setTime] = useState(0)
    const [choice, setChoice] = useState<MediaItem | null>(null)
    const [tournament, setTournament] = useState<TournamentState | null>(null)
    const [pending, setPending] = useState(false)

    const planned = items.filter((item) => item.status === 'planned')
    const activeCollection = collectionId
        ? collections.find((col) => col.id === collectionId) ?? null
        : null
    const collectionSet = activeCollection ? new Set(activeCollection.mediaIds) : null

    const candidates = planned.filter((item) =>
        (!kind || item.kind === kind) &&
        (!genre || item.genre === genre || item.extraGenres.includes(genre)) &&
        (!collectionSet || collectionSet.has(item.id)) &&
        (time === 0 || (item.runtime !== null && item.runtime <= time)))
    const withoutRuntime = time === 0 ? 0 : planned.filter((item) => item.runtime === null).length

    function resetSelection() {
        setChoice(null)
        setTournament(null)
    }

    function choose() {
        // Один и тот же вариант два раза подряд не предлагаем.
        const others = candidates.length > 1
            ? candidates.filter((item) => item.id !== choice?.id) : candidates
        setChoice(pickRandom(others))
    }

    function startTournament() {
        if (candidates.length < 2) return
        const seeded = shuffle(candidates).slice(0, 8)
        setChoice(null)
        setTournament({ pool: seeded, round: 1, totalRounds: seeded.length - 1 })
    }

    function pickDuelWinner(winner: MediaItem) {
        if (!tournament || tournament.pool.length < 2) return
        const rest = tournament.pool.slice(2)
        const nextPool = [...rest, winner]
        if (nextPool.length === 1) {
            setTournament(null)
            setChoice(nextPool[0])
        } else {
            setTournament({
                pool: nextPool,
                round: tournament.round + 1,
                totalRounds: tournament.totalRounds,
            })
        }
    }

    async function start(item: MediaItem) {
        setPending(true)
        try {
            await update(item.id, {
                status: 'watching',
                ...(item.kind === 'series' ? { season: item.season ?? 1, episode: item.episode ?? 0 } : { position: 0 }),
            })
            notify('success', 'Приятного просмотра', `«${item.title}» ждёт вас на главной`)
            navigate(`/media/${item.id}`)
        } catch (error: unknown) {
            notify('error', 'Не получилось', errorText(error, ''))
            setPending(false)
        }
    }

    const duel = tournament && tournament.pool.length >= 2
        ? [tournament.pool[0], tournament.pool[1]] as const
        : null

    return (
        <section className="hero hero-tall">
            <div className={`container tonight ${duel ? 'tonight-duel-layout' : ''}`}>
                <div className="hero-text">
                    <h1>Кино на вечер</h1>
                    <p>
                        {mode === 'random'
                            ? 'Выберем случайно из вашего списка «Буду смотреть».'
                            : 'Выбирайте лучший из двух вариантов — через пару раундов останется идеальный фильм на вечер.'}
                    </p>

                    <div className="segmented segmented-hall" role="group" aria-label="Режим выбора">
                        <button type="button" aria-pressed={mode === 'random'}
                            onClick={() => { setMode('random'); resetSelection() }}>
                            <Icon name="dice" size={16} /> Случайный выбор
                        </button>
                        <button type="button" aria-pressed={mode === 'tournament'}
                            onClick={() => { setMode('tournament'); resetSelection() }}>
                            <Icon name="trophy" size={16} /> Турнир 1 на 1
                        </button>
                    </div>

                    <div className="tonight-filters">
                        <label className="field">Что
                            <select value={kind} onChange={(event) => { setKind(event.target.value); resetSelection() }}>
                                <option value="">Фильм или сериал</option>
                                <option value="movie">Фильм</option>
                                <option value="series">Сериал</option>
                            </select>
                        </label>
                        <label className="field">Жанр
                            <select value={genre} onChange={(event) => { setGenre(event.target.value); resetSelection() }}>
                                <option value="">Любой</option>
                                {genres.filter((option) => planned.some((item) =>
                                    item.genre === option.id || item.extraGenres.includes(option.id)))
                                    .map((option) => <option key={option.id} value={option.id}>{option.name}</option>)}
                            </select>
                        </label>
                        <label className="field">Есть времени
                            <select value={time} onChange={(event) => { setTime(Number(event.target.value)); resetSelection() }}>
                                {times.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
                            </select>
                        </label>
                        {collections.length > 0 && (
                            <label className="field">Подборка
                                <select value={collectionId}
                                    onChange={(event) => { setCollectionId(event.target.value); resetSelection() }}>
                                    <option value="">Любая</option>
                                    {collections.map((col) => (
                                        <option key={col.id} value={col.id}>{col.name}</option>
                                    ))}
                                </select>
                            </label>
                        )}
                    </div>

                    <div className="actions">
                        {mode === 'random' ? (
                            <button type="button" className="button button-hot" disabled={candidates.length === 0} onClick={choose}>
                                <Icon name="dice" /> {choice ? 'Другой вариант' : 'Выбрать'}
                            </button>
                        ) : (
                            <button type="button" className="button button-hot" disabled={candidates.length < 2} onClick={startTournament}>
                                <Icon name="trophy" /> {duel || choice ? 'Новый турнир' : 'Начать турнир'}
                            </button>
                        )}
                        <span>{plural(candidates.length, 'вариант', 'варианта', 'вариантов')}</span>
                    </div>
                    {mode === 'tournament' && candidates.length < 2 && (
                        <p className="hint">Для турнира нужно минимум 2 записи в «Буду смотреть».</p>
                    )}
                    {withoutRuntime > 0 && (
                        <p className="hint">У {plural(withoutRuntime, 'записи', 'записей', 'записей')} не указана длительность, они не участвуют.</p>
                    )}
                    {planned.length === 0 && (
                        <p><Link to="/media/new">Добавьте</Link> что-нибудь в «Буду смотреть», и будет из чего выбирать.</p>
                    )}
                </div>

                <div className="tonight-screen" aria-live="polite">
                    {duel ? (
                        <div className="duel">
                            <p className="duel-round">
                                Раунд {tournament!.round} из {tournament!.totalRounds} — что хочется посмотреть сейчас?
                            </p>
                            <div className="duel-pair">
                                {duel.map((contender) => (
                                    <button key={contender.id} type="button" className="duel-card"
                                        onClick={() => pickDuelWinner(contender)}>
                                        <Poster item={contender} eager />
                                        <b>{contender.title}</b>
                                        <span>
                                            {[contender.year, contender.genreName,
                                                contender.runtime && formatMinutes(contender.runtime),
                                                contender.tmdbRating ? `TMDB ★ ${contender.tmdbRating}` : null]
                                                .filter(Boolean).join(' · ')}
                                        </span>
                                    </button>
                                ))}
                            </div>
                        </div>
                    ) : choice ? (
                        <div className="tonight-choice" key={choice.id}>
                            {mode === 'tournament' && <span className="badge">Победитель вечера</span>}
                            <Poster item={choice} eager />
                            <h2>{choice.title}</h2>
                            <p>
                                {[kindLabels[choice.kind], choice.year, choice.runtime && formatMinutes(choice.runtime)]
                                    .filter(Boolean).join(' · ')}
                            </p>
                            <button type="button" className="button button-light" disabled={pending}
                                onClick={() => void start(choice)}>Смотрим</button>
                        </div>
                    ) : (
                        <div className="ticket">
                            <Icon name={mode === 'tournament' ? 'trophy' : 'film'} size={54} />
                            <p>{mode === 'tournament' ? 'Нажмите «Начать турнир»' : 'Сегодня на экране…'}</p>
                        </div>
                    )}
                </div>
            </div>
        </section>
    )
}
