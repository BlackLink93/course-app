import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { createDemoCollections, createDemoItems, demoGenres } from '../lib/demoData'
import { withProgress } from '../lib/episodes'
import type { Collection, CollectionDraft, MediaDraft, MediaItem, MediaPatch } from '../types/media'
import { StoreContext } from './context'
import type { Store, ToastKind } from './context'
import { ToastList } from './StoreProvider'

type Toast = { id: number; kind: ToastKind; title: string; text?: string }

const storageItemsKey = 'kinovecher-demo-items-v3'
const storageCollectionsKey = 'kinovecher-demo-collections-v3'
const storageGoalKey = 'kinovecher-demo-goal-v1'

function readSaved<T>(key: string, fallback: () => T): T {
    try {
        const raw = sessionStorage.getItem(key)
        if (raw) return JSON.parse(raw) as T
    } catch {
        // Игнорируем сбой хранилища.
    }
    return fallback()
}

// Полностью рабочий локальный демо-каталог без регистрации и обращения к БД.
export function DemoStoreProvider({ onExit, children }: { onExit: () => void; children: ReactNode }) {
    const [items, setItems] = useState<MediaItem[]>(() => readSaved(storageItemsKey, createDemoItems))
    const [collections, setCollections] = useState<Collection[]>(() =>
        readSaved(storageCollectionsKey, createDemoCollections),
    )
    const [yearlyGoal, setYearlyGoalState] = useState<number | null>(() =>
        readSaved<number | null>(storageGoalKey, () => 25),
    )
    // Свежие данные для правок подряд: React применяет setState не сразу.
    const itemsRef = useRef(items)
    const collectionsRef = useRef(collections)
    const [posterLinks, setPosterLinks] = useState<Record<string, string>>({})
    const [toasts, setToasts] = useState<Toast[]>([])

    useEffect(() => {
        try { sessionStorage.setItem(storageItemsKey, JSON.stringify(items)) } catch { /* ignore */ }
    }, [items])

    useEffect(() => {
        try { sessionStorage.setItem(storageCollectionsKey, JSON.stringify(collections)) } catch { /* ignore */ }
    }, [collections])

    useEffect(() => {
        try { sessionStorage.setItem(storageGoalKey, JSON.stringify(yearlyGoal)) } catch { /* ignore */ }
    }, [yearlyGoal])

    const notify = useCallback((kind: ToastKind, title: string, text?: string) => {
        const id = Date.now() + Math.random()
        setToasts((current) => [...current.slice(-2), { id, kind, title, text }])
        setTimeout(() => {
            setToasts((current) => current.filter((toast) => toast.id !== id))
        }, kind === 'error' ? 8000 : 4000)
    }, [])

    const store = useMemo<Store>(() => {
        function changeItems(change: (current: MediaItem[]) => MediaItem[]) {
            itemsRef.current = change(itemsRef.current)
            setItems(itemsRef.current)
        }

        function changeCollections(change: (current: Collection[]) => Collection[]) {
            collectionsRef.current = change(collectionsRef.current)
            setCollections(collectionsRef.current)
        }

        const genreMap = new Map(demoGenres.map((g) => [g.id, g.name]))

        async function create(draft: MediaDraft, poster: Blob | null) {
            const id = `demo-${crypto.randomUUID()}`
            const now = new Date().toISOString()
            let posterPath: string | null = null
            if (poster) {
                posterPath = `demo/${id}`
                const url = URL.createObjectURL(poster)
                setPosterLinks((current) => ({ ...current, [posterPath!]: url }))
            }
            const created: MediaItem = {
                ...draft,
                id,
                genreName: genreMap.get(draft.genre) ?? draft.genre,
                posterPath,
                createdAt: now,
                updatedAt: now,
            }
            changeItems((current) => [created, ...current])
            return created
        }

        async function update(id: string, patch: MediaPatch) {
            const now = new Date().toISOString()
            const item = itemsRef.current.find((entry) => entry.id === id)
            if (!item) throw new Error('Запись не найдена.')
            const updated: MediaItem = {
                ...item,
                ...withProgress(item, patch),
                genreName: genreMap.get(patch.genre ?? item.genre) ?? item.genreName,
                updatedAt: now,
            }
            changeItems((current) => current.map((entry) => entry.id === id ? updated : entry))
            return updated
        }

        async function setPoster(item: MediaItem, poster: Blob | null) {
            if (!poster) {
                await update(item.id, { posterPath: null })
                return
            }
            const path = `demo/${item.id}-${Date.now()}`
            const url = URL.createObjectURL(poster)
            setPosterLinks((current) => ({ ...current, [path]: url }))
            await update(item.id, { posterPath: path })
        }

        async function remove(item: MediaItem) {
            changeItems((current) => current.filter((old) => old.id !== item.id))
            changeCollections((current) => current.map((col) => ({
                ...col, mediaIds: col.mediaIds.filter((id) => id !== item.id),
            })))
        }

        async function clearAll() {
            changeItems(() => [])
            changeCollections(() => [])
        }

        async function setYearlyGoal(target: number | null) {
            setYearlyGoalState(target)
        }

        async function createCollection(draft: CollectionDraft) {
            const name = draft.name.trim()
            if (collections.some((c) => c.name.toLowerCase() === name.toLowerCase())) {
                throw new Error('Подборка с таким названием уже есть.')
            }
            const created: Collection = {
                id: `demo-col-${crypto.randomUUID()}`,
                name,
                description: draft.description.trim(),
                mediaIds: [],
                shareToken: null,
                shareNotes: false,
                createdAt: new Date().toISOString(),
            }
            changeCollections((current) => [...current, created])
            return created
        }

        function patchCollection(id: string, patch: Partial<Collection>) {
            const found = collectionsRef.current.find((col) => col.id === id)
            if (!found) throw new Error('Подборка не найдена.')
            const result: Collection = { ...found, ...patch }
            changeCollections((current) => current.map((col) => col.id === id ? result : col))
            return result
        }

        async function updateCollection(id: string, draft: CollectionDraft) {
            const name = draft.name.trim()
            if (collections.some((c) => c.id !== id && c.name.toLowerCase() === name.toLowerCase())) {
                throw new Error('Подборка с таким названием уже есть.')
            }
            return patchCollection(id, { name, description: draft.description.trim() })
        }

        async function setCollectionSharing(id: string, shareToken: string | null, shareNotes: boolean) {
            return patchCollection(id, { shareToken, shareNotes })
        }

        async function deleteCollection(id: string) {
            changeCollections((current) => current.filter((col) => col.id !== id))
        }

        async function toggleCollectionItem(collectionId: string, mediaId: string, include: boolean) {
            changeCollections((current) => current.map((col) => {
                if (col.id !== collectionId) return col
                const next = include
                    ? [...new Set([...col.mediaIds, mediaId])]
                    : col.mediaIds.filter((id) => id !== mediaId)
                return { ...col, mediaIds: next }
            }))
        }

        return {
            userId: 'demo-user',
            email: 'demo@kinovecher.local',
            isDemo: true,
            exitDemo: () => {
                try {
                    sessionStorage.removeItem(storageItemsKey)
                    sessionStorage.removeItem(storageCollectionsKey)
                    sessionStorage.removeItem(storageGoalKey)
                } catch { /* ignore */ }
                onExit()
            },
            items,
            collections,
            yearlyGoal,
            setYearlyGoal,
            load: { status: 'success' },
            genres: demoGenres,
            posterLinks,
            sharedLinks: {},
            canShareLinks: false,
            refreshSharedLinks: () => undefined,
            reload: () => {
                changeItems(createDemoItems)
                changeCollections(createDemoCollections)
                setYearlyGoalState(25)
            },
            create, update, setPoster, remove, clearAll,
            createCollection, updateCollection, setCollectionSharing, deleteCollection, toggleCollectionItem,
            notify,
        }
    }, [items, collections, yearlyGoal, posterLinks, notify, onExit])

    return (
        <StoreContext value={store}>
            {children}
            <ToastList toasts={toasts} onClose={(id) => setToasts((current) => current.filter((t) => t.id !== id))} />
        </StoreContext>
    )
}
