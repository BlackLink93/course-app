import { createClient } from '@supabase/supabase-js'
import type { SupabaseClient } from '@supabase/supabase-js'
import { authOptions, fetchWithTimeout } from './auth.js'
import { publishableKey, supabaseUrl } from './config.js'
import { findKinopoiskId } from './kinopoisk.js'
import type { SummaryMedia } from './summary.js'
import { enrichFromCatalog, findMatch, findPoster, findRecommendations, findTrailer, findWatchProviders, getSeriesReleases } from './catalog.js'
import type { EpisodeDate } from './catalog.js'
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
    'id, title, kind, status, rating, tmdb_rating, favorite, runtime_min, watched_on, episode, season_episodes, episodes, rewatch_count, genres!media_entries_genre_id_fkey(id, name), media_entry_genres(genres!media_entry_genres_genre_id_fkey(id, name))'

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
    'id, owner_id, genre_id, title, original_title, description, kind, status, release_year, rating, favorite, note, watched_on, runtime_min, position_min, season, episode, season_episodes, poster_path, watch_url, source_id, episodes, tmdb_poster, tmdb_id, tmdb_rating, director, cast_names, rewatch_count, created_at, updated_at, genres!media_entries_genre_id_fkey(id, name), media_entry_genres(genre_id)'

// Поля сайта → столбцы базы. Владелец — пользователь, которого проверил requireUser.
function toRow(userId: string, input: CreateMediaInput) {
    return {
        owner_id: userId,
        genre_id: input.genre,
        title: input.title,
        original_title: input.originalTitle,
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
        source_id: input.sourceId,
        episodes: input.episodes,
        tmdb_poster: input.tmdbPoster,
        tmdb_id: input.tmdbId,
        tmdb_rating: input.tmdbRating,
        director: input.director,
        cast_names: input.cast,
        rewatch_count: input.rewatchCount,
    }
}

export async function insertMedia(supabase: SupabaseClient, userId: string, input: CreateMediaInput) {
    const { data, error } = await supabase
        .from('media_entries')
        .insert(toRow(userId, input))
        .select(mediaColumns)
        .single()

    if (error) throw mapSupabaseError(error)

    if (input.extraGenres.length > 0) {
        const links = input.extraGenres.map((genreId) => ({ media_id: data.id, genre_id: genreId }))
        const { error: linkError } = await supabase.from('media_entry_genres').insert(links)
        if (linkError) throw mapSupabaseError(linkError)
        const { data: full, error: reloadError } = await supabase
            .from('media_entries')
            .select(mediaColumns)
            .eq('id', data.id)
            .single()
        if (reloadError) throw mapSupabaseError(reloadError)
        return full
    }
    return data
}

// Ищет постеры для записей без картинки. Заодно сохраняет tmdb_id, если нашёлся.
export async function fillPosters(supabase: SupabaseClient, ids: string[]) {
    const { data, error } = await supabase
        .from('media_entries')
        .select('id, title, release_year, kind, tmdb_id')
        .in('id', ids)
        .is('poster_path', null)
        .is('tmdb_poster', null)
    if (error) throw new Error(`Не удалось прочитать записи: ${error.message}`)

    const found: Record<string, string> = {}
    // По 5 запросов сразу, чтобы не перегружать кинобазу.
    for (let from = 0; from < data.length; from += 5) {
        await Promise.all(data.slice(from, from + 5).map(async (row) => {
            const match = await findMatch(row.title, row.release_year, row.kind)
            const poster = match?.poster ?? await findPoster(row.title, row.release_year, row.kind)
            if (!poster) return
            const patch: { tmdb_poster: string; tmdb_id?: number } = { tmdb_poster: poster }
            if (!row.tmdb_id && match?.id) patch.tmdb_id = match.id
            const { error } = await supabase
                .from('media_entries').update(patch).eq('id', row.id)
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
        .select('title, release_year, kind, tmdb_poster, tmdb_id')
        .eq('id', id)
        .maybeSingle()
    if (error) throw new Error(`Не удалось прочитать запись: ${error.message}`)
    if (!data) throw new HttpError(404, 'NOT_FOUND', 'Запись не найдена')
    return findTrailer(data.title, data.release_year, data.kind, data.tmdb_poster, data.tmdb_id)
}

// Запоминает номер фильма в TMDB, чтобы в следующий раз не искать его по названию.
// Запрос к базе уходит только при await. Сбой не мешает показать ответ.
async function rememberTmdbId(supabase: SupabaseClient, id: string, tmdbId: number) {
    const { error } = await supabase.from('media_entries').update({ tmdb_id: tmdbId }).eq('id', id)
    if (error) console.error(`Не удалось запомнить tmdb_id: ${error.message}`)
}

// Рекомендации TMDB для записи пользователя. При первом совпадении запоминаем tmdb_id.
export async function loadRecommendations(supabase: SupabaseClient, id: string) {
    const { data, error } = await supabase
        .from('media_entries')
        .select('title, release_year, kind, tmdb_poster, tmdb_id')
        .eq('id', id)
        .maybeSingle()
    if (error) throw new Error(`Не удалось прочитать запись: ${error.message}`)
    if (!data) throw new HttpError(404, 'NOT_FOUND', 'Запись не найдена')
    const result = await findRecommendations(
        data.title, data.release_year, data.kind, data.tmdb_poster, data.tmdb_id,
    )
    if (!data.tmdb_id && result.tmdbId) {
        await rememberTmdbId(supabase, id, result.tmdbId)
    }
    return result.items
}

// Легальные онлайн-кинотеатры (TMDB / JustWatch) для записи пользователя.
export async function loadWatchProviders(supabase: SupabaseClient, id: string) {
    const { data, error } = await supabase
        .from('media_entries')
        .select('title, release_year, kind, tmdb_poster, tmdb_id')
        .eq('id', id)
        .maybeSingle()
    if (error) throw new Error(`Не удалось прочитать запись: ${error.message}`)
    if (!data) throw new HttpError(404, 'NOT_FOUND', 'Запись не найдена')
    const result = await findWatchProviders(
        data.title, data.release_year, data.kind, data.tmdb_poster, data.tmdb_id,
    )
    if (!data.tmdb_id && result.tmdbId) {
        await rememberTmdbId(supabase, id, result.tmdbId)
    }
    return { region: result.region, link: result.link, providers: result.providers }
}

// Номер на Кинопоиске для записи пользователя. Найденный номер запоминаем.
export async function loadKinopoiskId(supabase: SupabaseClient, id: string): Promise<string | null> {
    const { data, error } = await supabase
        .from('media_entries')
        .select('title, release_year, kind, tmdb_poster, tmdb_id, source_id')
        .eq('id', id)
        .maybeSingle()
    if (error) throw new Error(`Не удалось прочитать запись: ${error.message}`)
    if (!data) throw new HttpError(404, 'NOT_FOUND', 'Запись не найдена')
    if (data.source_id) return data.source_id
    const tmdbId: number | null = data.tmdb_id ??
        (await findMatch(data.title, data.release_year, data.kind, data.tmdb_poster))?.id ?? null
    if (!tmdbId) return null
    const kinopoiskId = await findKinopoiskId(data.kind, tmdbId)
    if (kinopoiskId) {
        const { error: saveError } = await supabase
            .from('media_entries').update({ source_id: kinopoiskId }).eq('id', id)
        if (saveError) console.error(`Не удалось запомнить номер Кинопоиска: ${saveError.message}`)
    }
    return kinopoiskId
}

export type Release = { id: string; last: EpisodeDate | null; next: EpisodeDate | null }

const maxReleaseSeries = 100

// Даты серий для сериалов, которые человек смотрит или уже досмотрел.
// Сбой по одному сериалу не мешает показать остальные.
export async function loadReleases(supabase: SupabaseClient): Promise<Release[]> {
    const { data, error } = await supabase
        .from('media_entries')
        .select('id, title, release_year, kind, tmdb_id, tmdb_poster')
        .eq('kind', 'series')
        .in('status', ['watching', 'watched'])
        .order('updated_at', { ascending: false })
        .limit(maxReleaseSeries)
    if (error) throw new Error(`Не удалось прочитать записи: ${error.message}`)

    const releases: Release[] = []
    for (let from = 0; from < data.length; from += 5) {
        await Promise.all(data.slice(from, from + 5).map(async (row) => {
            try {
                let tmdbId: number | null = row.tmdb_id
                if (!tmdbId) {
                    const match = await findMatch(row.title, row.release_year, 'series', row.tmdb_poster)
                    if (!match) return
                    tmdbId = match.id
                    await rememberTmdbId(supabase, row.id, tmdbId)
                }
                const { last, next } = await getSeriesReleases(tmdbId)
                if (last || next) releases.push({ id: row.id, last, next })
            } catch (error) {
                if (error instanceof HttpError && error.code === 'CATALOG_DISABLED') throw error
            }
        }))
    }
    return releases
}

type EnrichRow = {
    id: string
    title: string
    release_year: number
    kind: 'movie' | 'series'
    tmdb_id: number | null
    tmdb_poster: string | null
    original_title: string
    tmdb_rating: number | null
    director: string
    cast_names: string
    runtime_min: number | null
    description: string
    genre_id: string
    source_id: string | null
    media_entry_genres?: { genre_id: string }[]
}

// Дозаполняет недостающие метаданные из TMDB, не перезаписывая заполненные пользователем поля.
export async function enrichMediaEntries(supabase: SupabaseClient, ids: string[]) {
    const { data, error } = await supabase
        .from('media_entries')
        .select('id, title, release_year, kind, tmdb_id, tmdb_poster, original_title, tmdb_rating, director, cast_names, runtime_min, description, genre_id, source_id, media_entry_genres(genre_id)')
        .in('id', ids)
        .overrideTypes<EnrichRow[], { merge: false }>()
    if (error) throw new Error(`Не удалось прочитать записи: ${error.message}`)

    let updated = 0
    for (let from = 0; from < data.length; from += 4) {
        await Promise.all(data.slice(from, from + 4).map(async (row) => {
            const details = await enrichFromCatalog(
                row.title, row.release_year, row.kind, row.tmdb_poster, row.tmdb_id,
            )
            if (!details) return

            const patch: Record<string, unknown> = {}
            if (!row.tmdb_id) patch.tmdb_id = details.id
            if (!row.tmdb_poster && details.poster) patch.tmdb_poster = details.poster
            if (!row.original_title && details.originalTitle) {
                patch.original_title = details.originalTitle.slice(0, 150)
            }
            if (row.tmdb_rating === null && details.tmdbRating !== null) {
                patch.tmdb_rating = details.tmdbRating
            }
            if (!row.director && details.director) patch.director = details.director
            if (!row.cast_names && details.cast) patch.cast_names = details.cast
            if (row.runtime_min === null && details.runtime !== null) patch.runtime_min = details.runtime
            if (!row.description && details.description) patch.description = details.description

            if (!row.source_id && details.kinopoiskId) patch.source_id = details.kinopoiskId

            const existingExtra = new Set((row.media_entry_genres ?? []).map((g) => g.genre_id))
            const toAdd = details.genres
                .filter((gid) => gid !== row.genre_id && !existingExtra.has(gid))
                .slice(0, Math.max(0, 5 - existingExtra.size))

            if (Object.keys(patch).length === 0 && toAdd.length === 0) return

            if (Object.keys(patch).length > 0) {
                const { error: updateErr } = await supabase
                    .from('media_entries').update(patch).eq('id', row.id)
                if (updateErr) throw mapSupabaseError(updateErr)
            }
            if (toAdd.length > 0) {
                await supabase
                    .from('media_entry_genres')
                    .insert(toAdd.map((genreId) => ({ media_id: row.id, genre_id: genreId })))
            }
            updated += 1
        }))
    }
    return { updated, total: data.length }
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
        const { data: inserted, error } = await supabase
            .from('media_entries')
            .insert(fresh.map((item) => toRow(userId, item)))
            .select('id')
        if (error) throw mapSupabaseError(error)

        const genreLinks: { media_id: string; genre_id: string }[] = []
        for (let i = 0; i < fresh.length; i += 1) {
            const mediaId = inserted?.[i]?.id
            if (!mediaId) continue
            for (const genreId of fresh[i].extraGenres) {
                genreLinks.push({ media_id: mediaId, genre_id: genreId })
            }
        }
        if (genreLinks.length > 0) {
            await supabase.from('media_entry_genres').insert(genreLinks)
        }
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
