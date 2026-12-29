import type { MediaKind } from './media'

export type ListMember = { userId: string; name: string }

export type SharedList = {
    id: string
    name: string
    ownerId: string
    members: ListMember[]
    count: number
}

export type SharedListItem = {
    id: string
    addedBy: string | null
    title: string
    kind: MediaKind
    year: number | null
    tmdbId: number | null
    tmdbPoster: string | null
    watched: boolean
}

export type SharedListDraft = Pick<SharedListItem, 'title' | 'kind' | 'year' | 'tmdbId' | 'tmdbPoster'>
