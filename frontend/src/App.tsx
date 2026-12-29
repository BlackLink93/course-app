import { Navigate, Route, Routes } from 'react-router'
import { RequireAuth } from './app/RequireAuth'
import { useAuth } from './hooks/useAuth'
import { useTheme } from './hooks/useTheme'
import { AuthPage } from './pages/AuthPage'
import { EditMediaPage } from './pages/EditMediaPage'
import { HomePage } from './pages/HomePage'
import { MediaDetailsPage } from './pages/MediaDetailsPage'
import { MediaPage } from './pages/MediaPage'
import { NewMediaPage } from './pages/NewMediaPage'
import { NotFoundPage } from './pages/NotFoundPage'
import { SettingsPage } from './pages/SettingsPage'
import { StatsPage } from './pages/StatsPage'
import { TonightPage } from './pages/TonightPage'

export default function App() {
    const auth = useAuth()
    useTheme()

    return (
        <Routes>
            <Route path="auth" element={<AuthPage auth={auth} />} />
            <Route element={<RequireAuth auth={auth} />}>
                <Route index element={<HomePage />} />
                <Route path="media" element={<MediaPage />} />
                <Route path="media/new" element={<NewMediaPage />} />
                <Route path="media/:id" element={<MediaDetailsPage />} />
                <Route path="media/:id/edit" element={<EditMediaPage />} />
                <Route path="tonight" element={<TonightPage />} />
                <Route path="stats" element={<StatsPage />} />
                <Route path="summary" element={<Navigate to="/stats" replace />} />
                <Route path="settings" element={<SettingsPage />} />
                <Route path="*" element={<NotFoundPage />} />
            </Route>
        </Routes>
    )
}
