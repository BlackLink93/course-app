import type { MediaDraft, MediaItem, MediaPatch } from '../types/media'
import { supabase } from '../lib/supabase'
import { apiFetch } from './api'
import { removePoster } from './posters'

// Строка таблицы media_entries: имена столбцов PostgreSQL (snake_case).
type MediaRow = {
    id: string
    genre_id: string
    title: string
    original_title: string
    description: string
    kind: MediaItem['kind']
    status: MediaItem['status']
    release_year: number
    rating: number | null
    favorite: boolean
    note: string
    watched_on: string | null
    runtime_min: number | null
    position_min: number | null
    season: number | null
    episode: number | null
    season_episodes: number | null
    poster_path: string | null
    watch_url: string | null
    stream_url: string | null
    source_id: string | null
    tmdb_poster: string | null
    tmdb_id: number | null
    tmdb_rating: number | null
    director: string
    cast_names: string
    rewatch_count: number
    created_at: string
    updated_at: string
    genres: { id: string; name: string } | null
    media_entry_genres?: { genre_id: string }[]
}

const mediaColumns =
    'id, genre_id, title, original_title, description, kind, status, release_year, rating, favorite, note, watched_on, runtime_min, position_min, season, episode, season_episodes, poster_path, watch_url, stream_url, source_id, tmdb_poster, tmdb_id, tmdb_rating, director, cast_names, rewatch_count, created_at, updated_at, genres!media_entries_genre_id_fkey(id, name), media_entry_genres(genre_id)'

// Поле сайта → столбец базы. Владельца здесь нет: его задаёт база.
const columns: Partial<Record<keyof MediaPatch, keyof MediaRow>> = {
    title: 'title',
    originalTitle: 'original_title',
    description: 'description',
    kind: 'kind',
    status: 'status',
    year: 'release_year',
    rating: 'rating',
    genre: 'genre_id',
    favorite: 'favorite',
    note: 'note',
    watchedOn: 'watched_on',
    runtime: 'runtime_min',
    position: 'position_min',
    season: 'season',
    episode: 'episode',
    seasonEpisodes: 'season_episodes',
    posterPath: 'poster_path',
    watchUrl: 'watch_url',
    streamUrl: 'stream_url',
    sourceId: 'source_id',
    tmdbPoster: 'tmdb_poster',
    tmdbId: 'tmdb_id',
    tmdbRating: 'tmdb_rating',
    director: 'director',
    cast: 'cast_names',
    rewatchCount: 'rewatch_count',
}

function fromRow(row: MediaRow): MediaItem {
    const extraGenres = [...new Set((row.media_entry_genres ?? []).map((entry) => entry.genre_id))]
        .filter((id) => id !== row.genre_id)
    return {
        id: row.id,
        title: row.title,
        originalTitle: row.original_title ?? '',
        description: row.description,
        kind: row.kind,
        status: row.status,
        year: row.release_year,
        rating: row.rating,
        genre: row.genre_id,
        genreName: row.genres?.name ?? row.genre_id,
        extraGenres,
        favorite: row.favorite,
        note: row.note,
        watchedOn: row.watched_on,
        runtime: row.runtime_min,
        position: row.position_min,
        season: row.season,
        episode: row.episode,
        seasonEpisodes: row.season_episodes,
        posterPath: row.poster_path,
        watchUrl: row.watch_url,
        streamUrl: row.stream_url ?? null,
        sourceId: row.source_id ?? null,
        tmdbPoster: row.tmdb_poster,
        tmdbId: row.tmdb_id ?? null,
        tmdbRating: row.tmdb_rating === null || row.tmdb_rating === undefined ? null : Number(row.tmdb_rating),
        director: row.director ?? '',
        cast: row.cast_names ?? '',
        rewatchCount: row.rewatch_count ?? 0,
        createdAt: row.created_at,
        updatedAt: row.updated_at,
    }
}

// Supabase отдаёт не больше 1000 строк за раз, поэтому читаем страницами.
const pageSize = 500

export async function getMediaEntries(): Promise<MediaItem[]> {
    const items: MediaItem[] = []
    for (let from = 0; ; from += pageSize) {
        // Условие владельца добавляет RLS; отдельный фильтр owner_id не нужен.
        const { data, error } = await supabase
            .from('media_entries')
            .select(mediaColumns)
            .order('created_at', { ascending: false })
            .order('id')
            .range(from, from + pageSize - 1)
            .overrideTypes<MediaRow[], { merge: false }>()

        if (error) throw new Error('Не удалось загрузить каталог. Проверьте интернет.')
        items.push(...data.map(fromRow))
        if (data.length < pageSize) return items
    }
}

// Создание идёт через наш сервер: React → Node → Supabase.
export async function createMediaEntry(draft: MediaDraft): Promise<MediaItem> {
    const row = await apiFetch<MediaRow>('/api/media', undefined, {
        method: 'POST',
        body: JSON.stringify(draft),
    })
    return fromRow(row)
}

export async function updateMediaEntry(id: string, patch: MediaPatch): Promise<MediaItem> {
    const entries = (Object.keys(patch) as (keyof MediaPatch)[])
        .filter((name) => columns[name] !== undefined)
        .map((name) => [columns[name]!, patch[name]])

    let updatedRow: MediaRow | null = null
    if (entries.length > 0) {
        const row = Object.fromEntries(entries)
        const { data, error } = await supabase
            .from('media_entries')
            .update(row)
            .eq('id', id)
            .select(mediaColumns)
            .overrideTypes<MediaRow[], { merge: false }>()

        if (error) throw new Error('Не удалось сохранить изменения. Попробуйте ещё раз.')
        if (data.length === 0) throw new Error('Такой записи больше нет.')
        updatedRow = data[0]
    }

    if (patch.extraGenres !== undefined) {
        const primaryGenre = patch.genre ?? updatedRow?.genre_id
        const desired = [...new Set(patch.extraGenres)].filter((genreId) => genreId !== primaryGenre).slice(0, 5)

        const { error: deleteError } = await supabase
            .from('media_entry_genres')
            .delete()
            .eq('media_id', id)
        if (deleteError) throw new Error('Не удалось обновить дополнительные жанры.')

        if (desired.length > 0) {
            const { error: insertError } = await supabase
                .from('media_entry_genres')
                .insert(desired.map((genreId) => ({ media_id: id, genre_id: genreId })))
            if (insertError) throw new Error('Не удалось сохранить дополнительные жанры.')
        }

        const { data, error } = await supabase
            .from('media_entries')
            .select(mediaColumns)
            .eq('id', id)
            .overrideTypes<MediaRow[], { merge: false }>()
        if (error || data.length === 0) throw new Error('Не удалось прочитать обновлённую запись.')
        return fromRow(data[0])
    }

    if (!updatedRow) throw new Error('Нет изменений для сохранения.')
    return fromRow(updatedRow)
}

export async function deleteMediaEntry(id: string): Promise<void> {
    const { error } = await supabase
        .from('media_entries')
        .delete()
        .eq('id', id)

    if (error) throw new Error('Не удалось удалить запись. Попробуйте ещё раз.')
}

// Удаляет все записи, подборки и загруженные постеры текущего пользователя под RLS.
export async function clearAllUserData(posterPaths: string[]): Promise<void> {
    const { error: colError } = await supabase
        .from('collections')
        .delete()
        .not('id', 'is', null)
    if (colError) throw new Error('Не удалось очистить подборки.')

    const { error: mediaError } = await supabase
        .from('media_entries')
        .delete()
        .not('id', 'is', null)
    if (mediaError) throw new Error('Не удалось очистить каталог.')

    await Promise.all(posterPaths.map((path) => removePoster(path)))
}

export type ImportResult = { created: number; skipped: number }

export async function importMedia(items: unknown[]): Promise<ImportResult> {
    return apiFetch<ImportResult>('/api/media/import', undefined, {
        method: 'POST',
        body: JSON.stringify({ items }),
    })
}
