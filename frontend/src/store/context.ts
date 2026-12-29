import { createContext, useContext } from 'react'
import type { Genre } from '../types/genre'
import type { ItemsLoad, MediaDraft, MediaItem, MediaPatch } from '../types/media'

export type ToastKind = 'success' | 'error' | 'info'

// Всё, что нужно страницам после входа.
export type Store = {
    userId: string
    email: string
    accessToken: string
    items: MediaItem[]
    load: ItemsLoad
    genres: Genre[]
    posterLinks: Record<string, string>
    reload: () => void
    create: (draft: MediaDraft, poster: Blob | null) => Promise<MediaItem>
    update: (id: string, patch: MediaPatch) => Promise<MediaItem>
    // poster: Blob — новый файл, null — убрать.
    setPoster: (item: MediaItem, poster: Blob | null) => Promise<void>
    remove: (item: MediaItem) => Promise<void>
    notify: (kind: ToastKind, title: string, text?: string) => void
}

export const StoreContext = createContext<Store | null>(null)

export function useStore(): Store {
    const store = useContext(StoreContext)
    if (!store) throw new Error('useStore работает только внутри StoreProvider')
    return store
}
