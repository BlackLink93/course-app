import { createClient } from '@supabase/supabase-js'
import type { SupabaseClient } from '@supabase/supabase-js'
import { authOptions, fetchWithTimeout } from './auth.js'
import { publishableKey, supabaseUrl } from './config.js'
import type { SummaryMedia } from './summary.js'
import { findPoster, findTrailer } from './catalog.js'
import { HttpError, mediaKey } from './validation.js'
import type { CreateMediaInput, SummaryKind } from './validation.js'

// Новый клиент на каждый запрос: он работает от имени одного пользователя.
export function createUserClient(token: string): SupabaseClient {
    return createClient(supabaseUrl, publishableKey, {
        accessToken: async () => token,
        auth: authOptions,
        global: { fetch: fetchWithTimeout },
    })
}

const pageSize = 500
const summaryColumns =
    'id, title, kind, status, rating, favorite, runtime_min, watched_on, genres(id, name)'

// Читает все записи пользователя частями по 500 строк.
export async function loadMediaForSummary(
    supabase: SupabaseClient,
    kind: SummaryKind,
): Promise<SummaryMedia[]> {
    const result: SummaryMedia[] = []
    for (let from = 0; ; from += pageSize) {
        let query = supabase.from('media_entries').select(summaryColumns)
        if (kind !== 'all') query = query.eq('kind', kind)

        const { data, error } = await query
            .order('id')
            .range(from, from + pageSize - 1)
            .overrideTypes<SummaryMedia[], { merge: false }>()

        if (error) throw new Error(`Не удалось прочитать записи: ${error.message}`)
        result.push(...data)
        if (data.length < pageSize) return result
    }
}

const mediaColumns =
    'id, owner_id, genre_id, title, description, kind, status, release_year, rating, favorite, note, watched_on, runtime_min, position_min, season, episode, season_episodes, poster_path, watch_url, tmdb_poster, created_at, updated_at, genres(id, name)'

// Поля сайта → столбцы базы. Владелец — пользователь, которого проверил requireUser.
function toRow(userId: string, input: CreateMediaInput) {
    return {
        owner_id: userId,
        genre_id: input.genre,
        title: input.title,
        description: input.description,
        kind: input.kind,
        status: input.status,
        release_year: input.year,
        rating: input.rating,
        favorite: input.favorite,
        note: input.note,
        watched_on: input.watchedOn,
        runtime_min: input.runtime,
        position_min: input.position,
        season: input.season,
        episode: input.episode,
        season_episodes: input.seasonEpisodes,
        watch_url: input.watchUrl,
        tmdb_poster: input.tmdbPoster,
    }
}

export async function insertMedia(supabase: SupabaseClient, userId: string, input: CreateMediaInput) {
    const { data, error } = await supabase
        .from('media_entries')
        .insert(toRow(userId, input))
        .select(mediaColumns)
        .single()

    if (error) throw mapSupabaseError(error)
    return data
}

// Ищет постеры для записей без картинки. Возвращает найденное: id → постер.
export async function fillPosters(supabase: SupabaseClient, ids: string[]) {
    const { data, error } = await supabase
        .from('media_entries')
        .select('id, title, release_year, kind')
        .in('id', ids)
        .is('poster_path', null)
        .is('tmdb_poster', null)
    if (error) throw new Error(`Не удалось прочитать записи: ${error.message}`)

    const found: Record<string, string> = {}
    // По 5 запросов сразу, чтобы не перегружать кинобазу.
    for (let from = 0; from < data.length; from += 5) {
        await Promise.all(data.slice(from, from + 5).map(async (row) => {
            const poster = await findPoster(row.title, row.release_year, row.kind)
            if (!poster) return
            const { error } = await supabase
                .from('media_entries').update({ tmdb_poster: poster }).eq('id', row.id)
            if (error) throw mapSupabaseError(error)
            found[row.id] = poster
        }))
    }
    return found
}

// Трейлер для записи пользователя. Чужую запись база не покажет.
export async function loadTrailer(supabase: SupabaseClient, id: string) {
    const { data, error } = await supabase
        .from('media_entries')
        .select('title, release_year, kind, tmdb_poster')
        .eq('id', id)
        .maybeSingle()
    if (error) throw new Error(`Не удалось прочитать запись: ${error.message}`)
    if (!data) throw new HttpError(404, 'NOT_FOUND', 'Запись не найдена')
    return findTrailer(data.title, data.release_year, data.kind, data.tmdb_poster)
}

// Восстанавливает записи из копии. То, что уже есть в каталоге, пропускает.
// Все новые записи добавляются одним запросом: либо все, либо ни одной.
export async function importMedia(supabase: SupabaseClient, userId: string, items: CreateMediaInput[]) {
    const known = new Set<string>()
    for (let from = 0; ; from += pageSize) {
        const { data, error } = await supabase
            .from('media_entries')
            .select('title, release_year, kind')
            .order('id')
            .range(from, from + pageSize - 1)
        if (error) throw new Error(`Не удалось прочитать записи: ${error.message}`)
        for (const row of data) known.add(mediaKey(row.title, row.release_year, row.kind))
        if (data.length < pageSize) break
    }

    const fresh = items.filter((item) => {
        const key = mediaKey(item.title, item.year, item.kind)
        if (known.has(key)) return false
        known.add(key)
        return true
    })
    if (fresh.length > 0) {
        const { error } = await supabase
            .from('media_entries')
            .insert(fresh.map((item) => toRow(userId, item)))
        if (error) throw mapSupabaseError(error)
    }
    return { created: fresh.length, skipped: items.length - fresh.length }
}

// Переводит коды ошибок базы в понятные ответы. Остальное станет 500.
function mapSupabaseError(error: { code: string; message: string }): Error {
    if (error.code === '23503') {
        return new HttpError(400, 'VALIDATION_ERROR', 'Проверьте поля записи', {
            genre: 'Такого жанра нет',
        })
    }
    if (error.code === '23514') {
        return new HttpError(400, 'VALIDATION_ERROR', 'База не приняла значения полей')
    }
    if (error.code === '23505') {
        return new HttpError(409, 'CONFLICT', 'Такая запись уже есть')
    }
    return new Error(`Ошибка базы: ${error.message}`)
}
