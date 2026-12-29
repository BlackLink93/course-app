import { useCallback, useEffect, useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import type { Session } from '@supabase/supabase-js'
import { useGenres } from '../hooks/useGenres'
import { errorText } from '../lib/text'
import { wakeServer } from '../services/api'
import {
    createMediaEntry, deleteMediaEntry, getMediaEntries, updateMediaEntry,
} from '../services/media'
import { getPosterLinks, removePoster, uploadPoster } from '../services/posters'
import type { ItemsLoad, MediaDraft, MediaItem, MediaPatch } from '../types/media'
import { StoreContext } from './context'
import type { Store, ToastKind } from './context'

type Toast = { id: number; kind: ToastKind; title: string; text?: string }

const toastIcons: Record<ToastKind, string> = { success: '✓', error: '✕', info: 'i' }

// Ссылки на постеры живут 6 часов, обновляем их раз в 5.
const linksRefreshMs = 5 * 60 * 60 * 1000

// Хранит личный каталог, пока человек вошёл. App создаёт его с key={userId},
// поэтому при смене аккаунта всё состояние прежнего пользователя исчезает.
export function StoreProvider({ session, children }: { session: Session; children: ReactNode }) {
    const userId = session.user.id
    const accessToken = session.access_token
    const [items, setItems] = useState<MediaItem[]>([])
    const [load, setLoad] = useState<ItemsLoad>({ status: 'loading' })
    const [attempt, setAttempt] = useState(0)
    const [posterLinks, setPosterLinks] = useState<Record<string, string>>({})
    const [linksAge, setLinksAge] = useState(0)
    const [toasts, setToasts] = useState<Toast[]>([])
    const { load: genresLoad } = useGenres(attempt)

    useEffect(wakeServer, [])

    useEffect(() => {
        let active = true
        getMediaEntries()
            .then((loaded) => {
                if (!active) return
                setItems(loaded)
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

        async function update(id: string, patch: MediaPatch) {
            const item = await updateMediaEntry(id, patch)
            replace(item)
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
            const item = await createMediaEntry(draft, accessToken)
            setItems((current) => [item, ...current])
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
            if (item.posterPath) await removePoster(item.posterPath)
        }

        return {
            userId,
            email: session.user.email ?? '',
            accessToken,
            items,
            load,
            genres: genresLoad.status === 'success' ? genresLoad.data : [],
            posterLinks,
            reload: () => {
                setLoad({ status: 'loading' })
                setAttempt((value) => value + 1)
            },
            create, update, setPoster, remove, notify,
        }
    }, [userId, session.user.email, accessToken, items, load, genresLoad, posterLinks, notify])

    return (
        <StoreContext value={store}>
            {children}
            <div className="toasts" role="status" aria-live="polite">
                {toasts.map((toast) => (
                    <div key={toast.id} className={`toast toast-${toast.kind}`}>
                        <span className="toast-icon" aria-hidden="true">{toastIcons[toast.kind]}</span>
                        <div>
                            <b>{toast.title}</b>
                            {toast.text && <p>{toast.text}</p>}
                        </div>
                        <button type="button" aria-label="Закрыть уведомление"
                            onClick={() => setToasts((current) => current.filter((item) => item.id !== toast.id))}>
                            ✕
                        </button>
                    </div>
                ))}
            </div>
        </StoreContext>
    )
}
