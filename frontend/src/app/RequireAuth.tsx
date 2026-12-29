import { Navigate, Outlet, useLocation } from 'react-router'
import type { AuthState } from '../hooks/useAuth'
import { StoreProvider } from '../store/StoreProvider'
import { AppLayout } from './AppLayout'

export function RequireAuth({ auth }: { auth: AuthState }) {
    const location = useLocation()

    if (auth.status === 'checking') {
        return <p role="status" className="splash">КиноВечер</p>
    }
    if (auth.status === 'guest') {
        return <Navigate to="/auth" replace
            state={{ from: location.pathname + location.search }} />
    }
    // key: при смене аккаунта каталог прежнего пользователя полностью забывается.
    return (
        <StoreProvider key={auth.session.user.id} session={auth.session}>
            <AppLayout><Outlet /></AppLayout>
        </StoreProvider>
    )
}
