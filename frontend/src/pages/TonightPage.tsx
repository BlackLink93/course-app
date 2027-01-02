import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { Icon } from '../components/Icon'
import { Poster } from '../components/Poster'
import { useSlow } from '../hooks/useSlow'
import { plannedDraft } from '../lib/draft'
import { errorText, formatMinutes, kindLabels, plural } from '../lib/text'
import { getCatalogDetails, getRandomItems } from '../services/catalog'
import type { RandomItem } from '../services/catalog'
import { useStore } from '../store/context'
import type { MediaItem } from '../types/media'

const times = [
    { value: 0, label: 'Сколько угодно' },
    { value: 45, label: 'До 45 минут' },
    { value: 100, label: 'До 1 ч 40 мин' },
    { value: 150, label: 'До 2 ч 30 мин' },
]

// Вариант на вечер: запись из своего каталога или фильм из всей кинобазы.
type Option = Pick<MediaItem, 'title' | 'kind' | 'genre' | 'genreName' | 'runtime' | 'tmdbRating' | 'posterPath' | 'tmdbPoster'> & {
    key: string
    year: number | null
    description: string
    item?: MediaItem
    found?: RandomItem
}

function pickRandom(items: Option[]): Option | null {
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
type Source = 'all' | 'mine'

type TournamentState = {
    pool: Option[]
    round: number
    totalRounds: number
}

// Выбирает случайный фильм или запускает мини-турнир «1 на 1»: из всей кинобазы или из «Буду смотреть».
export function TonightPage() {
    const { isDemo, items, genres, collections, create, update, notify } = useStore()
    const navigate = useNavigate()
    const [mode, setMode] = useState<Mode>('random')
    const [source, setSource] = useState<Source>(isDemo ? 'mine' : 'all')
    const [kind, setKind] = useState('')
    const [genre, setGenre] = useState('')
    const [collectionId, setCollectionId] = useState('')
    const [time, setTime] = useState(0)
    const [choice, setChoice] = useState<Option | null>(null)
    const [tournament, setTournament] = useState<TournamentState | null>(null)
    const [pending, setPending] = useState(false)
    const [searching, setSearching] = useState(false)
    const [emptyText, setEmptyText] = useState('')
    const slow = useSlow(searching)
    // Кинобаза отдаёт сразу пачку вариантов: следующие берём из неё, пока не кончится.
    const batch = useRef<Option[]>([])
    // Фильтр поменяли, пока шёл поиск, — старый ответ не нужен.
    const request = useRef(0)
    useEffect(() => () => { request.current += 1 }, [])

    const planned = items.filter((item) => item.status === 'planned')
    const activeCollection = collectionId
        ? collections.find((col) => col.id === collectionId) ?? null
        : null
    const collectionSet = activeCollection ? new Set(activeCollection.mediaIds) : null

    const matching = planned.filter((item) =>
        (!kind || item.kind === kind) &&
        (!genre || item.genre === genre || item.extraGenres.includes(genre)) &&
        (!collectionSet || collectionSet.has(item.id)) &&
        (time === 0 || (item.runtime !== null && item.runtime <= time)))
    const candidates: Option[] = matching.map((item) => ({ ...item, key: item.id, item }))
    const fromAll = source === 'all'
    const withoutRuntime = fromAll || time === 0 ? 0 : planned.filter((item) => item.runtime === null).length

    function resetSelection() {
        request.current += 1
        batch.current = []
        setSearching(false)
        setEmptyText('')
        setChoice(null)
        setTournament(null)
    }

    // Варианты из кинобазы. То, что уже есть в каталоге, не предлагаем.
    async function loadOptions(count: number): Promise<Option[] | null> {
        const current = ++request.current
        setEmptyText('')
        setSearching(true)
        try {
            const mine = new Set(items.map((item) => `${item.kind}${item.tmdbId}`))
            for (let attempt = 0; attempt < 3 && batch.current.length < count; attempt += 1) {
                const found = await getRandomItems({ kind, genre, minutes: time })
                if (current !== request.current) return null
                const known = new Set(batch.current.map((option) => option.key))
                for (const item of found) {
                    const key = `${item.kind}${item.id}`
                    if (mine.has(key) || known.has(key)) continue
                    batch.current.push({
                        key, found: item, title: item.title, kind: item.kind, year: item.year,
                        genre: item.genres[0] ?? '', genreName: genres.find(({ id }) => id === item.genres[0])?.name ?? '',
                        runtime: null, tmdbRating: item.tmdbRating ?? null, description: item.description,
                        posterPath: null, tmdbPoster: item.poster,
                    })
                }
                if (found.length === 0) break
            }
            if (batch.current.length < count) setEmptyText('По этим фильтрам ничего не нашлось. Попробуйте другой жанр или время.')
            return batch.current.splice(0, count)
        } catch (error: unknown) {
            if (current === request.current) notify('error', 'Не получилось выбрать', errorText(error, 'Попробуйте ещё раз.'))
            return null
        } finally {
            if (current === request.current) setSearching(false)
        }
    }

    async function choose() {
        if (fromAll) {
            const found = await loadOptions(1)
            if (found?.[0]) setChoice(found[0])
            return
        }
        // Один и тот же вариант два раза подряд не предлагаем.
        const others = candidates.length > 1
            ? candidates.filter((item) => item.key !== choice?.key) : candidates
        setChoice(pickRandom(others))
    }

    async function startTournament() {
        const pool = fromAll ? await loadOptions(8) : candidates
        if (!pool || pool.length < 2) return
        const seeded = shuffle(pool).slice(0, 8)
        setChoice(null)
        setTournament({ pool: seeded, round: 1, totalRounds: seeded.length - 1 })
    }

    function pickDuelWinner(winner: Option) {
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

    // Фильма из кинобазы в каталоге ещё нет: сначала добавляем его.
    async function add({ found }: Option, watching: boolean) {
        if (!found) return
        setPending(true)
        try {
            const details = await getCatalogDetails(found.kind, found.id)
            const draft = plannedDraft(details, genres[0]?.id ?? 'drama')
            const saved = await create({
                ...draft,
                ...(watching && {
                    status: 'watching',
                    ...(found.kind === 'series' ? { season: 1, episode: 0 } : { position: 0 }),
                }),
            }, null)
            notify('success', watching ? 'Приятного просмотра' : 'Добавлено в планы', `«${saved.title}»`)
            if (watching) navigate(`/media/${saved.id}`)
            else setPending(false)
        } catch (error: unknown) {
            notify('error', 'Не получилось', errorText(error, ''))
            setPending(false)
        }
    }

    async function start(option: Option) {
        const { item } = option
        if (!item) return add(option, true)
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
                            ? fromAll
                                ? 'Выберем случайно из всей кинобазы: вышедшее, с оценкой TMDB от 6. То, что у вас уже есть, не предложим.'
                                : 'Выберем случайно из вашего списка «Буду смотреть».'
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

                    {!isDemo && (
                        <div className="segmented segmented-hall" role="group" aria-label="Откуда выбирать">
                            <button type="button" aria-pressed={fromAll}
                                onClick={() => { setSource('all'); setCollectionId(''); resetSelection() }}>
                                Все фильмы
                            </button>
                            <button type="button" aria-pressed={!fromAll}
                                onClick={() => { setSource('mine'); setGenre(''); resetSelection() }}>
                                Мой список
                            </button>
                        </div>
                    )}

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
                                {genres.filter((option) => fromAll || planned.some((item) =>
                                    item.genre === option.id || item.extraGenres.includes(option.id)))
                                    .map((option) => <option key={option.id} value={option.id}>{option.name}</option>)}
                            </select>
                        </label>
                        <label className="field">Есть времени
                            <select value={time} onChange={(event) => { setTime(Number(event.target.value)); resetSelection() }}>
                                {times.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
                            </select>
                        </label>
                        {!fromAll && collections.length > 0 && (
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
                            <button type="button" className="button button-hot" disabled={searching || (!fromAll && candidates.length === 0)}
                                onClick={() => void choose()}>
                                <Icon name="dice" /> {searching ? 'Выбираем…' : choice ? 'Другой вариант' : 'Выбрать'}
                            </button>
                        ) : (
                            <button type="button" className="button button-hot" disabled={searching || (!fromAll && candidates.length < 2)}
                                onClick={() => void startTournament()}>
                                <Icon name="trophy" /> {searching ? 'Выбираем…' : duel || choice ? 'Новый турнир' : 'Начать турнир'}
                            </button>
                        )}
                        {!fromAll && <span>{plural(candidates.length, 'вариант', 'варианта', 'вариантов')}</span>}
                    </div>
                    {slow && <p role="status" className="hint">Сервер просыпается, это может занять около минуты…</p>}
                    {emptyText && <p role="status" className="hint">{emptyText}</p>}
                    {!fromAll && mode === 'tournament' && candidates.length < 2 && (
                        <p className="hint">Для турнира нужно минимум 2 записи в «Буду смотреть».</p>
                    )}
                    {withoutRuntime > 0 && (
                        <p className="hint">У {plural(withoutRuntime, 'записи', 'записей', 'записей')} не указана длительность, они не участвуют.</p>
                    )}
                    {!fromAll && planned.length === 0 && (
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
                                    <button key={contender.key} type="button" className="duel-card"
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
                        <div className="tonight-choice" key={choice.key}>
                            {mode === 'tournament' && <span className="badge">Победитель вечера</span>}
                            <Poster item={choice} eager />
                            <h2>{choice.title}</h2>
                            <p>
                                {[kindLabels[choice.kind], choice.year, choice.genreName, choice.runtime && formatMinutes(choice.runtime),
                                    choice.tmdbRating ? `TMDB ★ ${choice.tmdbRating}` : null].filter(Boolean).join(' · ')}
                            </p>
                            {choice.found && choice.description && <p className="tonight-about">{choice.description}</p>}
                            <div className="actions">
                                <button type="button" className="button button-light" disabled={pending}
                                    onClick={() => void start(choice)}>Смотрим</button>
                                {choice.found && (
                                    <button type="button" className="button button-glass"
                                        disabled={pending || items.some((item) => item.kind === choice.kind && item.tmdbId === choice.found?.id)}
                                        onClick={() => void add(choice, false)}>В планы</button>
                                )}
                            </div>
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
