import { useState } from 'react'
import type { FormEvent } from 'react'
import { useGenres } from '../hooks/useGenres'
import { emptyMediaFilters } from '../services/media'
import type { MediaFilters } from '../services/media'

type MediaFiltersFormProps = {
    value: MediaFilters
    pending: boolean
    onApply: (filters: MediaFilters) => void
}

// Панель фильтров. Изменения полей меняют только черновик (draft),
// запрос к базе уходит по кнопке «Применить».
export function MediaFiltersForm({ value, pending, onApply }: MediaFiltersFormProps) {
    const [draft, setDraft] = useState<MediaFilters>(value)
    const { load: genresLoad } = useGenres()

    function submit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault()
        onApply({ ...draft, query: draft.query.trim() })
    }

    function reset() {
        setDraft(emptyMediaFilters)
        onApply(emptyMediaFilters)
    }

    return (
        <form className="filter" onSubmit={submit}>
            <label htmlFor="filter-query">Название</label>
            <input id="filter-query" type="search" maxLength={100}
                value={draft.query}
                onChange={(e) => setDraft({ ...draft, query: e.target.value })} />

            <label htmlFor="filter-status">Статус</label>
            <select id="filter-status" value={draft.status} onChange={(e) => {
                const status = e.target.value
                if (status === 'all' || status === 'planned' || status === 'watching' || status === 'watched') {
                    setDraft({ ...draft, status })
                }
            }}>
                <option value="all">Все</option>
                <option value="planned">Запланировано</option>
                <option value="watching">Смотрю</option>
                <option value="watched">Просмотрено</option>
            </select>

            <label htmlFor="filter-genre">Жанр</label>
            <select id="filter-genre" value={draft.genreId}
                onChange={(e) => setDraft({ ...draft, genreId: e.target.value })}>
                <option value="all">Все</option>
                {genresLoad.status === 'success' && genresLoad.data.map((genre) => (
                    <option key={genre.id} value={genre.id}>{genre.name}</option>
                ))}
            </select>

            <button type="submit" disabled={pending}>Применить</button>
            <button type="button" onClick={reset} disabled={pending}>Сбросить</button>
            {pending && <span role="status">Загружаем…</span>}
        </form>
    )
}