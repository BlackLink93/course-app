import { useCallback, useEffect, useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import type { Session } from '@supabase/supabase-js'
import { useGenres } from '../hooks/useGenres'
import { getWatched, withProgress } from '../lib/episodes'
import { errorText } from '../lib/text'
import { wakeServer } from '../services/api'
import {
    createCollection as apiCreateCollection,
    deleteCollection as apiDeleteCollection,
    getCollections,
    setCollectionMembership,
    setCollectionSharing as apiSetCollectionSharing,
    updateCollection as apiUpdateCollection,
} from '../services/collections'
import { getYearlyGoal, saveYearlyGoal } from '../services/goals'
import {
    clearAllUserData, createMediaEntry, deleteMediaEntry, getMediaEntries, updateMediaEntry,
} from '../services/media'
import { getPosterLinks, removePoster, uploadPoster } from '../services/posters'
import { getCanShareLinks, getSharedLinks } from '../services/sharedLinks'
import type { Collection, CollectionDraft, ItemsLoad, MediaDraft, MediaItem, MediaPatch } from '../types/media'
import { StoreContext } from './context'
import type { Store, ToastKind } from './context'

type Toast = { id: number; kind: ToastKind; title: string; text?: string }

const toastIcons: Record<ToastKind, string> = { success: '✓', error: '✕', info: 'i' }

// Ссылки на постеры живут 6 часов, обновляем их раз в 5.
const linksRefreshMs = 5 * 60 * 60 * 1000
const currentYear = new Date().getFullYear()

export function ToastList({ toasts, onClose }: { toasts: Toast[]; onClose: (id: number) => void }) {
    return (
        <div className="toasts" role="status" aria-live="polite">
            {toasts.map((toast) => (
                <div key={toast.id} className={`toast toast-${toast.kind}`}>
                    <span className="toast-icon" aria-hidden="true">{toastIcons[toast.kind]}</span>
                    <div>
                        <b>{toast.title}</b>
                        {toast.text && <p>{toast.text}</p>}
                    </div>
                    <button type="button" aria-label="Закрыть уведомление" onClick={() => onClose(toast.id)}>
                        ✕
                    </button>
                </div>
            ))}
        </div>
    )
}

// Хранит личный каталог, пока человек вошёл. App создаёт его с key={userId},
// поэтому при смене аккаунта всё состояние прежнего пользователя исчезает.
export function StoreProvider({ session, children }: { session: Session; children: ReactNode }) {
    const userId = session.user.id
    const [items, setItems] = useState<MediaItem[]>([])
    const [collections, setCollections] = useState<Collection[]>([])
    const [yearlyGoal, setYearlyGoalState] = useState<number | null>(null)
    const [load, setLoad] = useState<ItemsLoad>({ status: 'loading' })
    const [attempt, setAttempt] = useState(0)
    const [posterLinks, setPosterLinks] = useState<Record<string, string>>({})
    const [linksAge, setLinksAge] = useState(0)
    const [sharedLinks, setSharedLinks] = useState<Record<string, string>>({})
    const [canShareLinks, setCanShareLinks] = useState(false)
    const [toasts, setToasts] = useState<Toast[]>([])
    const { load: genresLoad } = useGenres(attempt)

    useEffect(wakeServer, [])

    useEffect(() => {
        let active = true
        Promise.all([
            getMediaEntries(),
            getCollections().catch(() => [] as Collection[]),
            getYearlyGoal(currentYear).catch(() => null),
            getSharedLinks().catch(() => ({})),
            getCanShareLinks().catch(() => false),
        ])
            .then(([loadedItems, loadedCollections, loadedGoal, loadedLinks, canShare]) => {
                if (!active) return
                setItems(loadedItems)
                setCollections(loadedCollections)
                setYearlyGoalState(loadedGoal)
                setSharedLinks(loadedLinks)
                setCanShareLinks(canShare)
                setLoad({ status: 'success' })
            })
            .catch((error: unknown) => {
                if (active) setLoad({ status: 'error', message: errorText(error, 'Не удалось загрузить каталог.') })
            })
        return () => { active = false }
    }, [attempt])

    // Временные ссылки запрашиваем одним запросом на все постеры.
    const posterPaths = useMemo(() => items
        .map((item) => item.posterPath)
        .filter((path) => path !== null)
        .sort()
        .join('\n'), [items])

    useEffect(() => {
        if (posterPaths === '') return
        let active = true
        getPosterLinks(posterPaths.split('\n'))
            .then((links) => { if (active) setPosterLinks(links) })
            .catch(() => undefined)
        return () => { active = false }
    }, [posterPaths, linksAge])

    useEffect(() => {
        const timer = setInterval(() => setLinksAge((value) => value + 1), linksRefreshMs)
        return () => clearInterval(timer)
    }, [])

    const notify = useCallback((kind: ToastKind, title: string, text?: string) => {
        const id = Date.now() + Math.random()
        setToasts((current) => [...current.slice(-2), { id, kind, title, text }])
        setTimeout(() => {
            setToasts((current) => current.filter((toast) => toast.id !== id))
        }, kind === 'error' ? 8000 : 4000)
    }, [])

    const store = useMemo<Store>(() => {
        function replace(item: MediaItem) {
            setItems((current) => current.map((old) => old.id === item.id ? item : old))
        }

        // Общую ссылку меняет сама база, поэтому после своей правки перечитываем список.
        function refreshSharedLinks() {
            if (canShareLinks) getSharedLinks().then(setSharedLinks).catch(() => undefined)
        }

        async function update(id: string, patch: MediaPatch) {
            const old = items.find((entry) => entry.id === id)
            const item = await updateMediaEntry(id, old ? withProgress(old, patch) : patch)
            replace(item)
            if ('watchUrl' in patch) refreshSharedLinks()
            return item
        }

        async function setPoster(item: MediaItem, poster: Blob | null) {
            const path = poster ? await uploadPoster(userId, poster) : null
            try {
                await update(item.id, { posterPath: path })
            } catch (error) {
                // Запись не изменилась — новый файл не нужен.
                if (path) await removePoster(path)
                throw error
            }
            if (item.posterPath) await removePoster(item.posterPath)
        }

        async function create(draft: MediaDraft, poster: Blob | null) {
            const item = await createMediaEntry({ ...draft, episodes: getWatched(draft) })
            setItems((current) => [item, ...current])
            if (item.watchUrl) refreshSharedLinks()
            if (poster) {
                try {
                    await setPoster(item, poster)
                } catch {
                    // Запись уже создана, поэтому повторять форму нельзя.
                    notify('error', 'Запись добавлена, но без постера', 'Попробуйте загрузить его ещё раз в редактировании')
                }
            }
            return item
        }

        async function remove(item: MediaItem) {
            await deleteMediaEntry(item.id)
            setItems((current) => current.filter((old) => old.id !== item.id))
            setCollections((current) => current.map((col) => ({
                ...col, mediaIds: col.mediaIds.filter((id) => id !== item.id),
            })))
            if (item.posterPath) await removePoster(item.posterPath)
        }

        async function clearAll() {
            const paths = items.map((item) => item.posterPath).filter((p): p is string => p !== null)
            await clearAllUserData(paths)
            setItems([])
            setCollections([])
            setPosterLinks({})
        }

        async function setYearlyGoal(target: number | null) {
            const saved = await saveYearlyGoal(currentYear, target)
            setYearlyGoalState(saved)
        }

        async function createCollection(draft: CollectionDraft) {
            const created = await apiCreateCollection(draft)
            setCollections((current) => [...current, created])
            return created
        }

        async function updateCollection(id: string, draft: CollectionDraft) {
            const updated = await apiUpdateCollection(id, draft)
            setCollections((current) => current.map((col) => col.id === id ? updated : col))
            return updated
        }

        async function setCollectionSharing(id: string, shareToken: string | null, shareNotes: boolean) {
            const updated = await apiSetCollectionSharing(id, shareToken, shareNotes)
            setCollections((current) => current.map((col) => col.id === id ? updated : col))
            return updated
        }

        async function deleteCollection(id: string) {
            await apiDeleteCollection(id)
            setCollections((current) => current.filter((col) => col.id !== id))
        }

        async function toggleCollectionItem(collectionId: string, mediaId: string, include: boolean) {
            await setCollectionMembership(collectionId, mediaId, include)
            setCollections((current) => current.map((col) => {
                if (col.id !== collectionId) return col
                const next = include
                    ? [...new Set([...col.mediaIds, mediaId])]
                    : col.mediaIds.filter((id) => id !== mediaId)
                return { ...col, mediaIds: next }
            }))
        }

        return {
            userId,
            email: session.user.email ?? '',
            isDemo: false,
            items,
            collections,
            yearlyGoal,
            setYearlyGoal,
            load,
            genres: genresLoad.status === 'success' ? genresLoad.data : [],
            posterLinks,
            sharedLinks,
            canShareLinks,
            refreshSharedLinks,
            reload: () => {
                setLoad({ status: 'loading' })
                setAttempt((value) => value + 1)
            },
            create, update, setPoster, remove, clearAll,
            createCollection, updateCollection, setCollectionSharing, deleteCollection, toggleCollectionItem,
            notify,
        }
    }, [userId, session.user.email, items, collections, yearlyGoal, load, genresLoad, posterLinks, sharedLinks, canShareLinks, notify])

    return (
        <StoreContext value={store}>
            {children}
            <ToastList toasts={toasts} onClose={(id) => setToasts((current) => current.filter((t) => t.id !== id))} />
        </StoreContext>
    )
}
