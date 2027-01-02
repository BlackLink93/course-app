import { supabase } from '../lib/supabase'
import type { MediaItem } from '../types/media'

const pageSize = 1000

type SharedKey = Pick<MediaItem, 'kind' | 'tmdbId'>

export function sharedKey({ kind, tmdbId }: SharedKey): string {
    return `${kind}:${tmdbId}`
}

// Ссылки, которые владелец сайта дал всем. Ключ — тип и номер TMDB.
export async function getSharedLinks(): Promise<Record<string, string>> {
    const links: Record<string, string> = {}
    for (let from = 0; ; from += pageSize) {
        const { data, error } = await supabase
            .from('shared_watch_links')
            .select('kind, tmdb_id, url')
            .order('kind')
            .order('tmdb_id')
            .range(from, from + pageSize - 1)
        if (error) throw error
        for (const row of data as { kind: MediaItem['kind']; tmdb_id: number; url: string }[]) {
            links[sharedKey({ kind: row.kind, tmdbId: row.tmdb_id })] = row.url
        }
        if (data.length < pageSize) return links
    }
}

// Нужно только для подсказки в форме. Настоящую проверку делает база.
export async function getCanShareLinks(): Promise<boolean> {
    const { data, error } = await supabase.from('catalog_admins').select('user_id').limit(1)
    if (error) throw error
    return data.length > 0
}

// Ссылка пользователя, которую владелец сайта может сделать общей.
export type LinkRequest = {
    id: string
    kind: MediaItem['kind']
    tmdbId: number
    title: string
    year: number
    url: string
    status: 'pending' | 'approved' | 'rejected'
}

// Чужие заявки база отдаёт только владельцу сайта, остальным — пустой список.
export async function getLinkRequests(): Promise<LinkRequest[]> {
    const { data, error } = await supabase
        .from('watch_link_requests')
        .select('id, kind, tmdb_id, title, release_year, url, status')
        .neq('status', 'rejected')
        .order('created_at', { ascending: false })
        .limit(200)
    if (error) throw new Error('Не удалось загрузить ссылки пользователей.')
    return data.map((row) => ({
        id: row.id, kind: row.kind, tmdbId: row.tmdb_id, title: row.title,
        year: row.release_year, url: row.url, status: row.status,
    }))
}

export async function reviewLinkRequest(id: string, approve: boolean): Promise<void> {
    const { error } = await supabase.rpc('review_link_request', { p_id: id, p_approve: approve })
    if (error) {
        throw new Error(error.code === '22023'
            ? 'Этого сервиса уже нет в списке официальных.'
            : 'Не удалось сохранить решение. Обновите страницу.')
    }
}
