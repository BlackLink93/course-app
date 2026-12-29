import { supabase } from '../lib/supabase'
import type { Collection, CollectionDraft, SharedCollection } from '../types/media'

type CollectionRow = {
    id: string
    name: string
    description: string
    share_token: string | null
    share_notes: boolean
    created_at: string
    collection_items: { media_id: string }[]
}

const columns = 'id, name, description, share_token, share_notes, created_at, collection_items(media_id)'

function fromRow(row: CollectionRow): Collection {
    return {
        id: row.id,
        name: row.name,
        description: row.description,
        shareToken: row.share_token ?? null,
        shareNotes: Boolean(row.share_notes),
        mediaIds: (row.collection_items ?? []).map((item) => item.media_id),
        createdAt: row.created_at,
    }
}

export function generateShareToken(): string {
    const bytes = new Uint8Array(12)
    crypto.getRandomValues(bytes)
    return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')
}

export async function getCollections(): Promise<Collection[]> {
    const { data, error } = await supabase
        .from('collections')
        .select(columns)
        .order('created_at', { ascending: true })
        .overrideTypes<CollectionRow[], { merge: false }>()

    if (error) throw new Error('Не удалось загрузить подборки.')
    return data.map(fromRow)
}

export async function createCollection(draft: CollectionDraft): Promise<Collection> {
    const name = draft.name.trim()
    const description = draft.description.trim()
    const { data, error } = await supabase
        .from('collections')
        .insert({ name, description })
        .select(columns)
        .single()
        .overrideTypes<CollectionRow, { merge: false }>()

    if (error) {
        if (error.code === '23505') throw new Error('Подборка с таким названием уже есть.')
        throw new Error('Не удалось создать подборку.')
    }
    return fromRow(data)
}

export async function updateCollection(id: string, draft: CollectionDraft): Promise<Collection> {
    const name = draft.name.trim()
    const description = draft.description.trim()
    const { data, error } = await supabase
        .from('collections')
        .update({ name, description })
        .eq('id', id)
        .select(columns)
        .single()
        .overrideTypes<CollectionRow, { merge: false }>()

    if (error) {
        if (error.code === '23505') throw new Error('Подборка с таким названием уже есть.')
        throw new Error('Не удалось обновить подборку.')
    }
    return fromRow(data)
}

export async function setCollectionSharing(
    id: string,
    shareToken: string | null,
    shareNotes: boolean,
): Promise<Collection> {
    const { data, error } = await supabase
        .from('collections')
        .update({ share_token: shareToken, share_notes: shareNotes })
        .eq('id', id)
        .select(columns)
        .single()
        .overrideTypes<CollectionRow, { merge: false }>()

    if (error) throw new Error('Не удалось обновить настройки доступа.')
    return fromRow(data)
}

export async function deleteCollection(id: string): Promise<void> {
    const { error } = await supabase.from('collections').delete().eq('id', id)
    if (error) throw new Error('Не удалось удалить подборку.')
}

export async function setCollectionMembership(
    collectionId: string,
    mediaId: string,
    include: boolean,
): Promise<void> {
    if (include) {
        const { error } = await supabase
            .from('collection_items')
            .insert({ collection_id: collectionId, media_id: mediaId })
        if (error && error.code !== '23505') {
            throw new Error('Не удалось добавить запись в подборку.')
        }
    } else {
        const { error } = await supabase
            .from('collection_items')
            .delete()
            .eq('collection_id', collectionId)
            .eq('media_id', mediaId)
        if (error) throw new Error('Не удалось убрать запись из подборки.')
    }
}

// Добавляет в подборку сразу много записей. Их там ещё не должно быть.
export async function addManyToCollection(collectionId: string, mediaIds: string[]): Promise<void> {
    for (let from = 0; from < mediaIds.length; from += 500) {
        const { error } = await supabase.from('collection_items').insert(
            mediaIds.slice(from, from + 500).map((id) => ({ collection_id: collectionId, media_id: id })))
        if (error) throw new Error('Не удалось восстановить подборку.')
    }
}

// Публичное чтение одной подборки по секретному токену (без авторизации).
export async function getSharedCollection(token: string): Promise<SharedCollection | null> {
    if (!/^[a-f0-9]{24}$/.test(token)) return null
    const { data, error } = await supabase.rpc('get_shared_collection', { p_token: token })
    if (error) throw new Error('Не удалось загрузить подборку.')
    if (!data) return null
    return data as SharedCollection
}
