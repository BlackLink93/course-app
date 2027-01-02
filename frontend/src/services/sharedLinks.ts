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
