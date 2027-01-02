import { lazy, Suspense, useCallback, useState } from 'react'
import { Navigate, Outlet, Route, Routes } from 'react-router'
import { RequireAuth } from './app/RequireAuth'
import { useAuth } from './hooks/useAuth'
import { useTheme } from './hooks/useTheme'
import { useStore } from './store/context'

const AuthPage = lazy(() => import('./pages/AuthPage').then((m) => ({ default: m.AuthPage })))
const SharePage = lazy(() => import('./pages/SharePage').then((m) => ({ default: m.SharePage })))
const HomePage = lazy(() => import('./pages/HomePage').then((m) => ({ default: m.HomePage })))
const MediaPage = lazy(() => import('./pages/MediaPage').then((m) => ({ default: m.MediaPage })))
const NewMediaPage = lazy(() => import('./pages/NewMediaPage').then((m) => ({ default: m.NewMediaPage })))
const MediaDetailsPage = lazy(() => import('./pages/MediaDetailsPage').then((m) => ({ default: m.MediaDetailsPage })))
const EditMediaPage = lazy(() => import('./pages/EditMediaPage').then((m) => ({ default: m.EditMediaPage })))
const TonightPage = lazy(() => import('./pages/TonightPage').then((m) => ({ default: m.TonightPage })))
const StatsPage = lazy(() => import('./pages/StatsPage').then((m) => ({ default: m.StatsPage })))
const SettingsPage = lazy(() => import('./pages/SettingsPage').then((m) => ({ default: m.SettingsPage })))
const ListsPage = lazy(() => import('./pages/ListsPage').then((m) => ({ default: m.ListsPage })))
const JoinListPage = lazy(() => import('./pages/ListsPage').then((m) => ({ default: m.JoinListPage })))
const SharedListPage = lazy(() => import('./pages/SharedListPage').then((m) => ({ default: m.SharedListPage })))
const NotFoundPage = lazy(() => import('./pages/NotFoundPage').then((m) => ({ default: m.NotFoundPage })))

const demoFlagKey = 'kinovecher-demo'

// Статистика и настройки есть только в личном кабинете. В демо их адреса ведут на главную.
function AccountOnly() {
    return useStore().isDemo ? <Navigate to="/" replace /> : <Outlet />
}

function readDemoFlag(): boolean {
    try {
        return sessionStorage.getItem(demoFlagKey) === '1'
    } catch {
        return false
    }
}

export default function App() {
    const auth = useAuth()
    const [demo, setDemo] = useState(readDemoFlag)
    useTheme()

    const enterDemo = useCallback(() => {
        try { sessionStorage.setItem(demoFlagKey, '1') } catch { /* ignore */ }
        setDemo(true)
    }, [])

    const exitDemo = useCallback(() => {
        try { sessionStorage.removeItem(demoFlagKey) } catch { /* ignore */ }
        setDemo(false)
    }, [])

    return (
        <Suspense fallback={<p role="status" className="splash">КиноВечер</p>}>
            <Routes>
                <Route path="auth" element={<AuthPage auth={auth} demo={demo} onEnterDemo={enterDemo} />} />
                <Route path="share/:token" element={<SharePage />} />
                <Route element={<RequireAuth auth={auth} demo={demo} onExitDemo={exitDemo} />}>
                    <Route index element={<HomePage />} />
                    <Route path="media" element={<MediaPage />} />
                    <Route path="media/new" element={<NewMediaPage />} />
                    <Route path="media/:id" element={<MediaDetailsPage />} />
                    <Route path="media/:id/edit" element={<EditMediaPage />} />
                    <Route path="tonight" element={<TonightPage />} />
                    <Route path="lists" element={<ListsPage />} />
                    <Route path="lists/join/:token" element={<JoinListPage />} />
                    <Route path="lists/:id" element={<SharedListPage />} />
                    <Route element={<AccountOnly />}>
                        <Route path="stats" element={<StatsPage />} />
                        <Route path="summary" element={<Navigate to="/stats" replace />} />
                        <Route path="settings" element={<SettingsPage />} />
                    </Route>
                    <Route path="*" element={<NotFoundPage />} />
                </Route>
            </Routes>
        </Suspense>
    )
}
