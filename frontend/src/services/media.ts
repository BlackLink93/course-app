import type { MediaDraft, MediaItem, MediaPatch } from '../types/media'
import { supabase } from '../lib/supabase'
import { apiFetch } from './api'

// Строка таблицы media_entries: имена столбцов PostgreSQL (snake_case).
type MediaRow = {
    id: string
    genre_id: string
    title: string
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
    tmdb_poster: string | null
    created_at: string
    updated_at: string
    genres: { id: string; name: string } | null
}

const mediaColumns =
    'id, genre_id, title, description, kind, status, release_year, rating, favorite, note, watched_on, runtime_min, position_min, season, episode, season_episodes, poster_path, watch_url, tmdb_poster, created_at, updated_at, genres(id, name)'

// Поле сайта → столбец базы. Владельца здесь нет: его задаёт база.
const columns: Record<keyof MediaPatch, keyof MediaRow> = {
    title: 'title',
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
    tmdbPoster: 'tmdb_poster',
}

function fromRow(row: MediaRow): MediaItem {
    return {
        id: row.id,
        title: row.title,
        description: row.description,
        kind: row.kind,
        status: row.status,
        year: row.release_year,
        rating: row.rating,
        genre: row.genre_id,
        genreName: row.genres?.name ?? row.genre_id,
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
        tmdbPoster: row.tmdb_poster,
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
export async function createMediaEntry(
    draft: MediaDraft,
    accessToken: string,
): Promise<MediaItem> {
    const row = await apiFetch<MediaRow>('/api/media', accessToken, {
        method: 'POST',
        body: JSON.stringify(draft),
    })
    return fromRow(row)
}

export async function updateMediaEntry(id: string, patch: MediaPatch): Promise<MediaItem> {
    const row = Object.fromEntries(
        (Object.keys(patch) as (keyof MediaPatch)[])
            .map((name) => [columns[name], patch[name]]),
    )
    const { data, error } = await supabase
        .from('media_entries')
        .update(row)
        .eq('id', id)
        .select(mediaColumns)
        .overrideTypes<MediaRow[], { merge: false }>()

    if (error) throw new Error('Не удалось сохранить изменения. Попробуйте ещё раз.')
    if (data.length === 0) throw new Error('Такой записи больше нет.')
    return fromRow(data[0])
}

export async function deleteMediaEntry(id: string): Promise<void> {
    const { error } = await supabase
        .from('media_entries')
        .delete()
        .eq('id', id)

    if (error) throw new Error('Не удалось удалить запись. Попробуйте ещё раз.')
}

export type ImportResult = { created: number; skipped: number }

export async function importMedia(items: unknown[], accessToken: string): Promise<ImportResult> {
    return apiFetch<ImportResult>('/api/media/import', accessToken, {
        method: 'POST',
        body: JSON.stringify({ items }),
    })
}
