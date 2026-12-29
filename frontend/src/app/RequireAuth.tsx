import { Navigate, Outlet, useLocation } from 'react-router'
import type { AuthState } from '../hooks/useAuth'
import { DemoStoreProvider } from '../store/DemoStoreProvider'
import { StoreProvider } from '../store/StoreProvider'
import { AppLayout } from './AppLayout'

type RequireAuthProps = {
    auth: AuthState
    demo: boolean
    onExitDemo: () => void
}

export function RequireAuth({ auth, demo, onExitDemo }: RequireAuthProps) {
    const location = useLocation()

    if (auth.status === 'checking' && !demo) {
        return <p role="status" className="splash">КиноВечер</p>
    }
    if (auth.status === 'authenticated') {
        // key: при смене аккаунта каталог прежнего пользователя полностью забывается.
        return (
            <StoreProvider key={auth.session.user.id} session={auth.session}>
                <AppLayout><Outlet /></AppLayout>
            </StoreProvider>
        )
    }
    if (demo) {
        return (
            <DemoStoreProvider onExit={onExitDemo}>
                <AppLayout><Outlet /></AppLayout>
            </DemoStoreProvider>
        )
    }
    return <Navigate to="/auth" replace
        state={{ from: location.pathname + location.search }} />
}
