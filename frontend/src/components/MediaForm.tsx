import { useEffect, useMemo, useRef, useState } from 'react'
import type { ClipboardEvent, DragEvent, FormEvent } from 'react'
import { Link } from 'react-router'
import { useCatalogSearch } from '../hooks/useCatalogSearch'
import { useSlow } from '../hooks/useSlow'
import { errorText, kindLabels, maxYear, minYear, statusLabels, today } from '../lib/text'
import { getCatalogDetails, tmdbImage } from '../services/catalog'
import type { CatalogItem } from '../services/catalog'
import { preparePoster } from '../services/posters'
import { useStore } from '../store/context'
import type { MediaDraft, MediaItem, WatchStatus } from '../types/media'
import { Icon } from './Icon'
import { Poster } from './Poster'
import { RatingPicker } from './RatingPicker'

type NumberField = 'year' | 'runtime' | 'position' | 'season' | 'episode' | 'seasonEpisodes' | 'rewatchCount'
type Field = NumberField | 'title' | 'genre' | 'watchUrl' | 'streamUrl' | 'sourceId'

const limits: Record<NumberField, [number, number]> = {
    year: [minYear, maxYear],
    runtime: [1, 1000],
    position: [0, 1000],
    season: [1, 100],
    episode: [0, 2000],
    seasonEpisodes: [1, 2000],
    rewatchCount: [0, 999],
}

// Пусто — null, негодная ссылка — undefined. http:// заменяем на https://.
function normalizeUrl(text: string, maxLength = 1000): string | null | undefined {
    const value = text.trim().replace(/^http:\/\//i, 'https://').replace(/^https:\/\//i, 'https://')
    if (value === '') return null
    const valid = value.length <= maxLength && /^https:\/\/[^\s/]+\.\S+$/.test(value) && URL.canParse(value)
    return valid ? value : undefined
}

// Извлекает ID фильма из ссылки Кинопоиска (https://www.kinopoisk.ru/film/435/).
function extractKinopoiskId(text: string): string | null {
    const match = text.trim().match(/kinopoisk\.ru\/(?:film|series)\/([A-Za-z0-9_-]{1,64})/i)
    return match ? match[1] : null
}

// Пусто — null, негодный ID — undefined. Если вставили ссылку Кинопоиска — извлекаем ID.
function normalizeSourceId(text: string): string | null | undefined {
    const trimmed = text.trim()
    if (trimmed === '') return null
    const extracted = extractKinopoiskId(trimmed) ?? trimmed
    return extracted.length <= 64 && /^[A-Za-z0-9_-]+$/.test(extracted) ? extracted : undefined
}

// Постер в форме: undefined — не трогали, null — убрать, Blob — новый файл.
export type PosterChange = Blob | null | undefined

type MediaFormProps = {
    initialValues: MediaDraft
    item?: MediaItem
    onSave: (draft: MediaDraft, poster: PosterChange) => Promise<void>
    onCancel: () => void
}

export function MediaForm({ initialValues, item, onSave, onCancel }: MediaFormProps) {
    const { isDemo, items, genres, reload } = useStore()
    const [draft, setDraft] = useState(initialValues)
    // Числа храним как текст, пока человек печатает: иначе поле нельзя очистить.
    const [numbers, setNumbers] = useState<Record<NumberField, string>>(() => ({
        year: String(initialValues.year),
        runtime: String(initialValues.runtime ?? ''),
        position: String(initialValues.position ?? ''),
        season: String(initialValues.season ?? ''),
        episode: String(initialValues.episode ?? ''),
        seasonEpisodes: String(initialValues.seasonEpisodes ?? ''),
        rewatchCount: String(initialValues.rewatchCount ?? 0),
    }))
    const [poster, setPoster] = useState<PosterChange>(undefined)
    const [posterError, setPosterError] = useState('')
    const [submitted, setSubmitted] = useState(false)
    const [pending, setPending] = useState(false)
    const [submitError, setSubmitError] = useState('')
    const slow = useSlow(pending)
    // Что искать в кинобазе. Пусто — подсказки закрыты.
    const [search, setSearch] = useState('')
    const [filling, setFilling] = useState(false)
    const { items: suggestions } = useCatalogSearch(search, !isDemo)
    const fileInput = useRef<HTMLInputElement>(null)

    const preview = useMemo(() => poster ? URL.createObjectURL(poster) : '', [poster])
    useEffect(() => () => { if (preview) URL.revokeObjectURL(preview) }, [preview])

    // Проверяем только те поля, которые сейчас видны.
    const visible: NumberField[] = ['year', 'runtime']
    if (draft.status === 'watching' || draft.status === 'dropped') {
        visible.push(...(draft.kind === 'series'
            ? ['season', 'episode', 'seasonEpisodes'] as const : ['position'] as const))
    }
    if (draft.status === 'watched') {
        visible.push('rewatchCount')
    }

    const errors: Partial<Record<Field, string>> = {}
    if (draft.title.trim() === '') errors.title = 'Укажите название'
    if (!genres.some((genre) => genre.id === draft.genre)) errors.genre = 'Выберите жанр'
    for (const name of visible) {
        const [min, max] = limits[name]
        const text = numbers[name]
        if (text === '' && name !== 'year') continue
        if (text === '' || Number(text) < min || Number(text) > max) {
            errors[name] = `От ${min} до ${max}`
        }
    }
    if (!errors.position && !errors.runtime && visible.includes('position') &&
        numbers.position !== '' && numbers.runtime !== '' &&
        Number(numbers.position) > Number(numbers.runtime)) {
        errors.position = `Не больше длительности (${numbers.runtime} мин)`
    }
    if (!errors.episode && !errors.seasonEpisodes && visible.includes('episode') &&
        numbers.episode !== '' && numbers.seasonEpisodes !== '' &&
        Number(numbers.episode) > Number(numbers.seasonEpisodes)) {
        errors.episode = `Не больше числа серий в сезоне (${numbers.seasonEpisodes})`
    }

    const watchUrl = normalizeUrl(draft.watchUrl ?? '', 1000)
    if (watchUrl === undefined) errors.watchUrl = 'Скопируйте адрес страницы целиком, он начинается с https://'
    const streamUrl = normalizeUrl(draft.streamUrl ?? '', 2000)
    if (streamUrl === undefined) errors.streamUrl = 'Укажите прямую HTTPS-ссылку на поток (.m3u8 / .mp4)'
    const sourceId = normalizeSourceId(draft.sourceId ?? '')
    if (sourceId === undefined) errors.sourceId = 'Укажите ID фильма (цифры или латиница, до 64 символов)'
    const shown = submitted ? errors : {}

    const title = draft.title.trim().toLowerCase()
    const twin = title === '' ? undefined : items.find((other) => other.id !== item?.id &&
        other.title.toLowerCase() === title && other.kind === draft.kind)

    // Заполняет форму данными из кинобазы. Своё описание не заменяет.
    async function chooseSuggestion(choice: CatalogItem) {
        setSearch('')
        setFilling(true)
        setPosterError('')
        try {
            const found = await getCatalogDetails(choice.kind, choice.id)
            const season = Number(numbers.season || 1)
            const primary = found.genre ?? draft.genre
            const extraGenres = found.genres.filter((id) => id !== primary).slice(0, 5)
            setDraft((current) => ({
                ...current,
                title: found.title.slice(0, 150),
                originalTitle: found.originalTitle.slice(0, 150) || current.originalTitle,
                kind: found.kind,
                genre: primary,
                extraGenres: extraGenres.length > 0 ? extraGenres : current.extraGenres.filter((id) => id !== primary),
                description: current.description.trim() || found.description,
                tmdbPoster: found.poster ?? current.tmdbPoster,
                tmdbId: found.id,
                tmdbRating: found.tmdbRating ?? current.tmdbRating,
                director: current.director.trim() || found.director,
                cast: current.cast.trim() || found.cast,
            }))
            setNumbers((current) => ({
                ...current,
                year: found.year ? String(found.year) : current.year,
                runtime: found.runtime ? String(found.runtime) : current.runtime,
                seasonEpisodes: String(found.seasons[season] ?? current.seasonEpisodes),
            }))
        } catch (error: unknown) {
            setPosterError(errorText(error, 'Не удалось получить данные о фильме.'))
        } finally {
            setFilling(false)
        }
    }

    async function choosePoster(file: Blob | undefined | null) {
        if (!file) return
        setPosterError('')
        try {
            setPoster(await preparePoster(file))
        } catch (error: unknown) {
            setPosterError(errorText(error, 'Не удалось открыть картинку.'))
        }
    }

    function handlePaste(event: ClipboardEvent) {
        const file = [...event.clipboardData.files].find((entry) => entry.type.startsWith('image/'))
        if (!file) return
        event.preventDefault()
        void choosePoster(file)
    }

    function handleDrop(event: DragEvent) {
        event.preventDefault()
        void choosePoster(event.dataTransfer.files[0])
    }

    function toggleExtraGenre(genreId: string) {
        setDraft((current) => {
            const exists = current.extraGenres.includes(genreId)
            if (exists) {
                return { ...current, extraGenres: current.extraGenres.filter((id) => id !== genreId) }
            }
            if (current.extraGenres.length >= 5) return current
            return { ...current, extraGenres: [...current.extraGenres, genreId] }
        })
    }

    async function handleSubmit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault()
        if (pending) return
        setSubmitted(true)
        const firstError = Object.keys(errors)[0]
        if (firstError) {
            document.getElementById(`media-${firstError}`)?.focus()
            return
        }

        const number = (name: NumberField) =>
            visible.includes(name) && numbers[name] !== '' ? Number(numbers[name]) : null
        const watched = draft.status === 'watched'

        setPending(true)
        setSubmitError('')
        try {
            await onSave({
                ...draft,
                title: draft.title.trim(),
                originalTitle: draft.originalTitle.trim(),
                description: draft.description.trim(),
                note: draft.note.trim(),
                director: draft.director.trim(),
                cast: draft.cast.trim(),
                extraGenres: draft.extraGenres.filter((id) => id !== draft.genre).slice(0, 5),
                watchUrl: watchUrl ?? null,
                streamUrl: streamUrl ?? null,
                sourceId: sourceId ?? null,
                year: Number(numbers.year),
                rating: watched || draft.status === 'dropped' ? draft.rating : null,
                watchedOn: watched ? draft.watchedOn || null : null,
                runtime: number('runtime'),
                position: number('position'),
                season: number('season'),
                episode: number('episode'),
                seasonEpisodes: number('seasonEpisodes'),
                rewatchCount: watched ? (number('rewatchCount') ?? 0) : 0,
            }, poster)
        } catch (error: unknown) {
            setSubmitError(errorText(error, 'Не удалось сохранить запись.'))
            setPending(false)
        }
    }

    function numberInput(name: NumberField, label: string, placeholder: string) {
        return (
            <label className="field">
                {label}
                <input id={`media-${name}`} inputMode="numeric" value={numbers[name]} placeholder={placeholder}
                    aria-invalid={shown[name] ? true : undefined}
                    onChange={(event) => setNumbers({
                        ...numbers, [name]: event.target.value.replace(/\D/g, '').slice(0, 4),
                    })} />
                {shown[name] && <span className="field-error">{shown[name]}</span>}
            </label>
        )
    }

    function changeStatus(status: WatchStatus) {
        setDraft({
            ...draft, status,
            watchedOn: status === 'watched' ? draft.watchedOn ?? today() : draft.watchedOn,
        })
    }

    const ownPath = poster === undefined ? item?.posterPath ?? null : null
    const hasPicture = Boolean(poster || ownPath || draft.tmdbPoster)
    const searchLink = `https://yandex.ru/images/search?${new URLSearchParams({
        text: `${draft.title.trim()} ${numbers.year} постер`,
    })}`

    return (
        <form className="media-form" noValidate onPaste={handlePaste}
            onSubmit={(event) => void handleSubmit(event)}>
            <div className="form-poster" onDragOver={(event) => event.preventDefault()} onDrop={handleDrop}>
                {preview
                    ? <div className="poster"><img src={preview} alt="Выбранный постер" /></div>
                    : <Poster item={{
                        title: draft.title.trim() || 'Название',
                        genre: draft.genre,
                        posterPath: ownPath,
                        tmdbPoster: draft.tmdbPoster,
                    }} />}
                <input ref={fileInput} type="file" accept="image/*" hidden
                    onChange={(event) => {
                        void choosePoster(event.target.files?.[0])
                        event.target.value = ''
                    }} />
                <button type="button" className="button button-outline" onClick={() => fileInput.current?.click()}>
                    {hasPicture ? 'Заменить постер' : 'Загрузить постер'}
                </button>
                {hasPicture && (
                    <button type="button" className="button button-ghost" onClick={() => {
                        // Сначала убираем свою картинку, потом постер из кинобазы.
                        if (poster || ownPath) setPoster(null)
                        else setDraft({ ...draft, tmdbPoster: null })
                    }}>
                        Убрать постер
                    </button>
                )}
                {posterError && <p role="alert" className="field-error">{posterError}</p>}
                <p className="hint">
                    Можно перетащить файл сюда или вставить картинку через Ctrl+V.
                    {title !== '' && (
                        <> <a href={searchLink} target="_blank" rel="noopener noreferrer">Найти постер в Яндексе</a></>
                    )}
                </p>
            </div>

            <div className="form-fields">
                <div className="segmented" role="group" aria-label="Тип">
                    <button type="button" aria-pressed={draft.kind === 'movie'}
                        onClick={() => setDraft({ ...draft, kind: 'movie' })}>Фильм</button>
                    <button type="button" aria-pressed={draft.kind === 'series'}
                        onClick={() => setDraft({ ...draft, kind: 'series' })}>Сериал</button>
                </div>

                <label className="field">
                    Название
                    <input id="media-title" value={draft.title} maxLength={150} autoFocus={!item}
                        autoComplete="off"
                        aria-invalid={shown.title ? true : undefined}
                        onChange={(event) => {
                            setDraft({ ...draft, title: event.target.value })
                            setSearch(event.target.value)
                        }} />
                    {shown.title && <span className="field-error">{shown.title}</span>}
                </label>
                {suggestions.length > 0 && (
                    <div className="suggestions" role="group" aria-label="Подсказки из кинобазы">
                        {suggestions.map((choice) => (
                            <button key={`${choice.kind}${choice.id}`} type="button"
                                onClick={() => void chooseSuggestion(choice)}>
                                {choice.poster
                                    ? <img src={tmdbImage(choice.poster, 'w92')} alt="" loading="lazy" />
                                    : <span className="no-poster"><Icon name="film" /></span>}
                                <span>
                                    <b>{choice.title}</b>
                                    {[kindLabels[choice.kind], choice.year,
                                        choice.tmdbRating ? `★ ${choice.tmdbRating}` : null].filter(Boolean).join(' · ')}
                                </span>
                            </button>
                        ))}
                        <button type="button" className="link" onClick={() => setSearch('')}>Закрыть подсказки</button>
                    </div>
                )}
                {filling && <p role="status" className="hint">Заполняем…</p>}
                {item && !isDemo && search === '' && !filling && draft.title.trim().length > 1 && (
                    <button type="button" className="link self-start" onClick={() => setSearch(draft.title)}>
                        Найти в кинобазе
                    </button>
                )}
                {twin && (
                    <p className="hint">
                        Похоже, это уже есть в каталоге: <Link to={`/media/${twin.id}`}>{twin.title}, {twin.year}</Link>
                    </p>
                )}

                <div className="field-row">
                    <label className="field">
                        Основной жанр
                        <select id="media-genre" value={draft.genre} disabled={genres.length === 0}
                            aria-invalid={shown.genre ? true : undefined}
                            onChange={(event) => {
                                const next = event.target.value
                                setDraft({
                                    ...draft,
                                    genre: next,
                                    extraGenres: draft.extraGenres.filter((id) => id !== next),
                                })
                            }}>
                            <option value="">Выберите жанр</option>
                            {genres.map((genre) => (
                                <option key={genre.id} value={genre.id}>{genre.name}</option>
                            ))}
                        </select>
                        {shown.genre && <span className="field-error">{shown.genre}</span>}
                    </label>
                    {numberInput('year', 'Год выхода', '2026')}
                    {numberInput('runtime', draft.kind === 'movie' ? 'Длительность, мин' : 'Серия длится, мин', '120')}
                </div>
                {genres.length === 0 && (
                    <p className="hint">
                        Жанры не загрузились. <button type="button" className="link" onClick={reload}>Повторить</button>
                    </p>
                )}

                {genres.length > 1 && (
                    <div className="field">
                        <span>Дополнительные жанры <span className="hint">(до 5)</span></span>
                        <div className="genre-chips" role="group" aria-label="Дополнительные жанры">
                            {genres.filter((g) => g.id !== draft.genre).map((g) => {
                                const selected = draft.extraGenres.includes(g.id)
                                return (
                                    <button key={g.id} type="button" aria-pressed={selected}
                                        disabled={!selected && draft.extraGenres.length >= 5}
                                        onClick={() => toggleExtraGenre(g.id)}>
                                        {g.name}
                                    </button>
                                )
                            })}
                        </div>
                    </div>
                )}

                <div className="segmented" role="group" aria-label="Статус просмотра">
                    {(Object.keys(statusLabels) as WatchStatus[]).map((status) => (
                        <button key={status} type="button" aria-pressed={draft.status === status}
                            onClick={() => changeStatus(status)}>{statusLabels[status]}</button>
                    ))}
                </div>

                {(draft.status === 'watching' || draft.status === 'dropped') && draft.kind === 'series' && (
                    <div className="field-row">
                        {numberInput('season', 'Сезон', '1')}
                        {numberInput('episode', 'Просмотрено серий', '0')}
                        {numberInput('seasonEpisodes', 'Всего в сезоне', '10')}
                    </div>
                )}
                {(draft.status === 'watching' || draft.status === 'dropped') && draft.kind === 'movie' &&
                    numberInput('position', 'На какой минуте остановились', '45')}
                {(draft.status === 'watched' || draft.status === 'dropped') && (
                    <RatingPicker value={draft.rating}
                        onChange={(rating) => setDraft({ ...draft, rating })} />
                )}
                {draft.status === 'watched' && (
                    <div className="field-row field-row-2">
                        <label className="field">
                            Когда посмотрели
                            <input type="date" value={draft.watchedOn ?? ''} max={today()}
                                onChange={(event) => setDraft({ ...draft, watchedOn: event.target.value })} />
                        </label>
                        {numberInput('rewatchCount', 'Пересмотров', '0')}
                    </div>
                )}

                <details className="form-extra" open={Boolean(draft.originalTitle || draft.director || draft.cast)}>
                    <summary>Оригинальное название, режиссёр и актёры</summary>
                    <div className="form-extra-body">
                        <label className="field">
                            Оригинальное название
                            <input value={draft.originalTitle} maxLength={150} placeholder="Например: Interstellar"
                                onChange={(event) => setDraft({ ...draft, originalTitle: event.target.value })} />
                        </label>
                        <div className="field-row field-row-2">
                            <label className="field">
                                Режиссёр / шоураннер
                                <input value={draft.director} maxLength={150} placeholder="Кристофер Нолан"
                                    onChange={(event) => setDraft({ ...draft, director: event.target.value })} />
                            </label>
                            <label className="field">
                                В ролях
                                <input value={draft.cast} maxLength={300} placeholder="Через запятую"
                                    onChange={(event) => setDraft({ ...draft, cast: event.target.value })} />
                            </label>
                        </div>
                    </div>
                </details>

                <label className="field">
                    Где смотреть
                    <input id="media-watchUrl" type="url" inputMode="url" value={draft.watchUrl ?? ''}
                        placeholder="Вставьте ссылку на фильм или сериал"
                        aria-invalid={shown.watchUrl ? true : undefined}
                        onChange={(event) => {
                            const nextWatchUrl = event.target.value
                            const autoId = !draft.sourceId ? extractKinopoiskId(nextWatchUrl) : null
                            setDraft({
                                ...draft,
                                watchUrl: nextWatchUrl,
                                ...(autoId ? { sourceId: autoId } : {}),
                            })
                        }} />
                    {shown.watchUrl && <span className="field-error">{shown.watchUrl}</span>}
                </label>

                <label className="field">
                    ID фильма на Кинопоиске
                    <input id="media-sourceId" value={draft.sourceId ?? ''} maxLength={120}
                        placeholder="Например: 258687 (или вставьте ссылку kinopoisk.ru/film/...)"
                        aria-invalid={shown.sourceId ? true : undefined}
                        onChange={(event) => setDraft({ ...draft, sourceId: event.target.value })} />
                    {shown.sourceId && <span className="field-error">{shown.sourceId}</span>}
                    <span className="hint">Показывает кнопку прямой ссылки на kinopoisk.ru на карточке и странице фильма.</span>
                </label>

                <label className="field">
                    Ссылка на видеопоток (HLS .m3u8 / MP4)
                    <input id="media-streamUrl" type="url" inputMode="url" value={draft.streamUrl ?? ''}
                        placeholder="https://example.com/stream/master.m3u8"
                        aria-invalid={shown.streamUrl ? true : undefined}
                        onChange={(event) => setDraft({ ...draft, streamUrl: event.target.value })} />
                    {shown.streamUrl && <span className="field-error">{shown.streamUrl}</span>}
                    <span className="hint">Если указать прямую ссылку на поток, фильм откроется в плеере Video.js прямо в «Кинозале».</span>
                </label>

                <label className="field">
                    О чём
                    <textarea rows={3} maxLength={500} value={draft.description}
                        onChange={(event) => setDraft({ ...draft, description: event.target.value })} />
                </label>
                <label className="field">
                    Моя заметка
                    <textarea rows={3} maxLength={2000} value={draft.note}
                        placeholder="Кто посоветовал, что запомнилось"
                        onChange={(event) => setDraft({ ...draft, note: event.target.value })} />
                </label>
                <label className="checkbox">
                    <input type="checkbox" checked={draft.favorite}
                        onChange={(event) => setDraft({ ...draft, favorite: event.target.checked })} />
                    <Icon name="heart" size={18} /> В избранное
                </label>

                {submitError && <p role="alert" className="field-error">{submitError}</p>}
                {slow && <p role="status" className="hint">Сервер просыпается, это может занять около минуты…</p>}
                <div className="actions">
                    <button type="submit" className="button" disabled={pending || filling}>
                        {pending ? 'Сохраняем…' : 'Сохранить'}
                    </button>
                    <button type="button" className="button button-ghost" onClick={onCancel}>Отмена</button>
                </div>
            </div>
        </form>
    )
}
