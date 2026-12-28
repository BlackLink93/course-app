import { createClient } from '@supabase/supabase-js'
import type { SupabaseClient } from '@supabase/supabase-js'
import { authOptions } from './auth.js'
import { publishableKey, supabaseUrl } from './config.js'
import type { SummaryMedia } from './summary.js'
import { HttpError } from './validation.js'
import type { CreateMediaInput, SummaryKind } from './validation.js'

// Новый клиент на каждый запрос: он работает от имени одного пользователя.
export function createUserClient(token: string): SupabaseClient {
    return createClient(supabaseUrl, publishableKey, {
        accessToken: async () => token,
        auth: authOptions,
    })
}

const pageSize = 500

// Читает все записи пользователя частями по 500 строк.
export async function loadMediaForSummary(
    supabase: SupabaseClient,
    kind: SummaryKind,
): Promise<SummaryMedia[]> {
    const result: SummaryMedia[] = []
    for (let from = 0; ; from += pageSize) {
        let query = supabase.from('media_entries').select('status, rating')
        if (kind !== 'all') query = query.eq('kind', kind)

        const { data, error } = await query
            .order('id')
            .range(from, from + pageSize - 1)

        if (error) throw new Error(`Не удалось прочитать записи: ${error.message}`)
        result.push(...data)
        if (data.length < pageSize) return result
    }
}

const mediaColumns =
    'id, owner_id, genre_id, title, description, kind, status, release_year, rating, favorite, created_at, genres(id, name)'

// Создаёт запись. Владелец — пользователь, которого проверил requireUser.
export async function insertMedia(supabase: SupabaseClient, userId: string, input: CreateMediaInput) {
    const { data, error } = await supabase
        .from('media_entries')
        .insert({
            owner_id: userId,
            genre_id: input.genre,
            title: input.title,
            description: input.description,
            kind: input.kind,
            status: input.status,
            release_year: input.year,
            rating: input.rating,
            favorite: input.favorite,
        })
        .select(mediaColumns)
        .single()

    if (error) throw mapSupabaseError(error)
    return data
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