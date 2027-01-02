import { createContext, useContext } from 'react'
import type { Genre } from '../types/genre'
import type { Collection, CollectionDraft, ItemsLoad, MediaDraft, MediaItem, MediaPatch } from '../types/media'

export type ToastKind = 'success' | 'error' | 'info'

// Всё, что нужно страницам после входа (или в демо-режиме).
export type Store = {
    userId: string
    email: string
    isDemo: boolean
    exitDemo?: () => void
    items: MediaItem[]
    collections: Collection[]
    yearlyGoal: number | null
    setYearlyGoal: (target: number | null) => Promise<void>
    load: ItemsLoad
    genres: Genre[]
    posterLinks: Record<string, string>
    // Ссылки на просмотр, общие для всех, и может ли этот человек их давать.
    sharedLinks: Record<string, string>
    canShareLinks: boolean
    refreshSharedLinks: () => void
    reload: () => void
    create: (draft: MediaDraft, poster: Blob | null) => Promise<MediaItem>
    update: (id: string, patch: MediaPatch) => Promise<MediaItem>
    // poster: Blob — новый файл, null — убрать.
    setPoster: (item: MediaItem, poster: Blob | null) => Promise<void>
    remove: (item: MediaItem) => Promise<void>
    clearAll: () => Promise<void>
    createCollection: (draft: CollectionDraft) => Promise<Collection>
    updateCollection: (id: string, draft: CollectionDraft) => Promise<Collection>
    setCollectionSharing: (id: string, shareToken: string | null, shareNotes: boolean) => Promise<Collection>
    deleteCollection: (id: string) => Promise<void>
    toggleCollectionItem: (collectionId: string, mediaId: string, include: boolean) => Promise<void>
    notify: (kind: ToastKind, title: string, text?: string) => void
}

export const StoreContext = createContext<Store | null>(null)

export function useStore(): Store {
    const store = useContext(StoreContext)
    if (!store) throw new Error('useStore работает только внутри StoreProvider')
    return store
}
