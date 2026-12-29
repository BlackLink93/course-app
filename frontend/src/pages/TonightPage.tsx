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

// Выбирает случайный фильм или сериал из тех, что ждут просмотра.
export function TonightPage() {
    const { items, genres, collections, update, notify } = useStore()
    const navigate = useNavigate()
    const [kind, setKind] = useState('')
    const [genre, setGenre] = useState('')
    const [collectionId, setCollectionId] = useState('')
    const [time, setTime] = useState(0)
    const [choice, setChoice] = useState<MediaItem | null>(null)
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

    function choose() {
        // Один и тот же вариант два раза подряд не предлагаем.
        const others = candidates.length > 1
            ? candidates.filter((item) => item.id !== choice?.id) : candidates
        setChoice(pickRandom(others))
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

    return (
        <section className="hero hero-tall">
            <div className="container tonight">
                <div className="hero-text">
                    <h1>Кино на вечер</h1>
                    <p>Выберем случайно из вашего списка «Буду смотреть».</p>

                    <div className="tonight-filters">
                        <label className="field">Что
                            <select value={kind} onChange={(event) => { setKind(event.target.value); setChoice(null) }}>
                                <option value="">Фильм или сериал</option>
                                <option value="movie">Фильм</option>
                                <option value="series">Сериал</option>
                            </select>
                        </label>
                        <label className="field">Жанр
                            <select value={genre} onChange={(event) => { setGenre(event.target.value); setChoice(null) }}>
                                <option value="">Любой</option>
                                {genres.filter((option) => planned.some((item) =>
                                    item.genre === option.id || item.extraGenres.includes(option.id)))
                                    .map((option) => <option key={option.id} value={option.id}>{option.name}</option>)}
                            </select>
                        </label>
                        <label className="field">Есть времени
                            <select value={time} onChange={(event) => { setTime(Number(event.target.value)); setChoice(null) }}>
                                {times.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
                            </select>
                        </label>
                        {collections.length > 0 && (
                            <label className="field">Подборка
                                <select value={collectionId}
                                    onChange={(event) => { setCollectionId(event.target.value); setChoice(null) }}>
                                    <option value="">Любая</option>
                                    {collections.map((col) => (
                                        <option key={col.id} value={col.id}>{col.name}</option>
                                    ))}
                                </select>
                            </label>
                        )}
                    </div>

                    <div className="actions">
                        <button type="button" className="button button-hot" disabled={candidates.length === 0} onClick={choose}>
                            <Icon name="dice" /> {choice ? 'Другой вариант' : 'Выбрать'}
                        </button>
                        <span>{plural(candidates.length, 'вариант', 'варианта', 'вариантов')}</span>
                    </div>
                    {withoutRuntime > 0 && (
                        <p className="hint">У {plural(withoutRuntime, 'записи', 'записей', 'записей')} не указана длительность, они не участвуют.</p>
                    )}
                    {planned.length === 0 && (
                        <p><Link to="/media/new">Добавьте</Link> что-нибудь в «Буду смотреть», и будет из чего выбирать.</p>
                    )}
                </div>

                <div className="tonight-screen" aria-live="polite">
                    {choice ? (
                        <div className="tonight-choice" key={choice.id}>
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
                        <div className="ticket"><Icon name="film" size={54} /><p>Сегодня на экране…</p></div>
                    )}
                </div>
            </div>
        </section>
    )
}
