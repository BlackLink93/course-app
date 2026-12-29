import { supabase } from '../lib/supabase'
import type { MediaKind } from '../types/media'
import type { SharedList, SharedListDraft, SharedListItem } from '../types/sharedList'

type ListRow = {
    id: string
    name: string
    owner_id: string
    shared_list_members: { user_id: string; display_name: string }[]
    shared_list_items: { count: number }[]
}

type ItemRow = {
    id: string
    added_by: string | null
    title: string
    kind: MediaKind
    release_year: number | null
    tmdb_id: number | null
    tmdb_poster: string | null
    watched: boolean
}

const itemColumns = 'id, added_by, title, kind, release_year, tmdb_id, tmdb_poster, watched'

function fromItem(row: ItemRow): SharedListItem {
    return {
        id: row.id,
        addedBy: row.added_by,
        title: row.title,
        kind: row.kind,
        year: row.release_year,
        tmdbId: row.tmdb_id,
        tmdbPoster: row.tmdb_poster,
        watched: row.watched,
    }
}

const hints: Record<string, string> = {
    LIST_FULL: 'В списке уже 500 записей — это предел.',
    TOO_MANY_LISTS: 'Уже создано 30 списков — это предел.',
    TOO_MANY_MEMBERS: 'В списке уже 20 участников — это предел.',
}

function fail(error: { code?: string; hint?: string | null }, text: string): never {
    throw new Error(hints[error.hint ?? ''] ?? text)
}

// Чужие списки база не отдаёт: видны только те, где человек участник.
export async function getSharedLists(): Promise<SharedList[]> {
    const { data, error } = await supabase
        .from('shared_lists')
        .select('id, name, owner_id, shared_list_members(user_id, display_name), shared_list_items(count)')
        .order('created_at', { ascending: false })
        .overrideTypes<ListRow[], { merge: false }>()
    if (error) fail(error, 'Не удалось загрузить общие списки.')
    return data.map((row) => ({
        id: row.id,
        name: row.name,
        ownerId: row.owner_id,
        members: row.shared_list_members.map((member) => ({ userId: member.user_id, name: member.display_name })),
        count: row.shared_list_items[0]?.count ?? 0,
    }))
}

export async function getSharedListItems(listId: string): Promise<SharedListItem[]> {
    const { data, error } = await supabase
        .from('shared_list_items')
        .select(itemColumns)
        .eq('list_id', listId)
        .order('created_at', { ascending: false })
        .overrideTypes<ItemRow[], { merge: false }>()
    if (error) fail(error, 'Не удалось загрузить список.')
    return data.map(fromItem)
}

export async function createSharedList(name: string, displayName: string): Promise<string> {
    const { data, error } = await supabase.rpc('create_shared_list', {
        p_name: name.trim(), p_display_name: displayName.trim(),
    })
    if (error) fail(error, 'Не удалось создать список.')
    return data as string
}

export async function renameSharedList(id: string, name: string): Promise<void> {
    const { error } = await supabase.from('shared_lists').update({ name: name.trim() }).eq('id', id)
    if (error) fail(error, 'Не удалось переименовать список.')
}

export async function deleteSharedList(id: string): Promise<void> {
    const { error } = await supabase.from('shared_lists').delete().eq('id', id)
    if (error) fail(error, 'Не удалось удалить список.')
}

// Выйти самому или, если вы владелец, убрать участника.
export async function removeListMember(listId: string, userId: string): Promise<void> {
    const { error } = await supabase
        .from('shared_list_members')
        .delete()
        .eq('list_id', listId)
        .eq('user_id', userId)
    if (error) fail(error, 'Не получилось. Попробуйте ещё раз.')
}

export async function addListItem(listId: string, draft: SharedListDraft): Promise<SharedListItem> {
    const { data, error } = await supabase
        .from('shared_list_items')
        .insert({
            list_id: listId,
            title: draft.title.trim().slice(0, 150),
            kind: draft.kind,
            release_year: draft.year,
            tmdb_id: draft.tmdbId,
            tmdb_poster: draft.tmdbPoster,
        })
        .select(itemColumns)
        .single()
        .overrideTypes<ItemRow, { merge: false }>()
    if (error) fail(error, error.code === '23505' ? 'Это уже есть в списке.' : 'Не удалось добавить.')
    return fromItem(data)
}

export async function setListItemWatched(id: string, watched: boolean): Promise<void> {
    const { error } = await supabase.from('shared_list_items').update({ watched }).eq('id', id)
    if (error) fail(error, 'Не удалось сохранить отметку.')
}

export async function deleteListItem(id: string): Promise<void> {
    const { error } = await supabase.from('shared_list_items').delete().eq('id', id)
    if (error) fail(error, 'Не удалось убрать из списка.')
}

// Приглашение: длинный случайный код, который видит только владелец.
export async function getInvite(listId: string): Promise<string | null> {
    const { data, error } = await supabase
        .from('shared_list_invites').select('token').eq('list_id', listId)
    if (error) fail(error, 'Не удалось получить приглашение.')
    return (data[0]?.token as string | undefined) ?? null
}

export async function createInvite(listId: string): Promise<string> {
    const bytes = crypto.getRandomValues(new Uint8Array(16))
    const token = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('')
    const { error } = await supabase.from('shared_list_invites').insert({ list_id: listId, token })
    if (error) fail(error, 'Не удалось создать приглашение.')
    return token
}

export async function deleteInvite(listId: string): Promise<void> {
    const { error } = await supabase.from('shared_list_invites').delete().eq('list_id', listId)
    if (error) fail(error, 'Не удалось закрыть приглашение.')
}

export type InviteInfo = { name: string; ownerName: string }

export async function getInviteInfo(token: string): Promise<InviteInfo | null> {
    if (!/^[a-f0-9]{32}$/.test(token)) return null
    const { data, error } = await supabase.rpc('get_list_invite', { p_token: token })
    if (error) fail(error, 'Не удалось открыть приглашение.')
    return data as InviteInfo | null
}

// null — приглашение уже закрыли.
export async function joinSharedList(token: string, displayName: string): Promise<string | null> {
    const { data, error } = await supabase.rpc('join_shared_list', {
        p_token: token, p_display_name: displayName.trim(),
    })
    if (error) fail(error, 'Не удалось вступить в список.')
    return data as string | null
}
