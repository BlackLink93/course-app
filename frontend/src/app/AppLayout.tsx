import { useEffect } from 'react'
import type { ReactNode } from 'react'
import { Link, NavLink, useLocation } from 'react-router'
import { Icon } from '../components/Icon'
import type { IconName } from '../components/Icon'
import { LoadGate } from '../components/LoadGate'
import { supabase } from '../lib/supabase'
import { useStore } from '../store/context'

const links: { to: string; name: string; icon: IconName }[] = [
    { to: '/', name: 'Главная', icon: 'home' },
    { to: '/media', name: 'Каталог', icon: 'film' },
    { to: '/tonight', name: 'На вечер', icon: 'dice' },
    { to: '/stats', name: 'Статистика', icon: 'chart' },
    { to: '/settings', name: 'Настройки', icon: 'settings' },
]

export function AppLayout({ children }: { children: ReactNode }) {
    const { notify } = useStore()
    const { pathname } = useLocation()

    // Новая страница открывается сверху, а не там, где прокрутили прошлую.
    useEffect(() => { window.scrollTo(0, 0) }, [pathname])

    async function handleSignOut() {
        // local — выход только из текущего браузера.
        const { error } = await supabase.auth.signOut({ scope: 'local' })
        if (error) notify('error', 'Не удалось выйти', 'Попробуйте ещё раз.')
    }

    return (
        <div className="app">
            <a className="skip" href="#main">К содержанию</a>
            <header className="header">
                <div className="container header-inner">
                    <Link to="/" className="logo">КиноВечер</Link>
                    <nav aria-label="Основное меню">
                        {links.map((link) => (
                            <NavLink key={link.to} to={link.to} end={link.to === '/'}>
                                <Icon name={link.icon} /><span>{link.name}</span>
                            </NavLink>
                        ))}
                    </nav>
                    <Link to="/media/new" className="button header-add" aria-label="Добавить запись"><Icon name="plus" /></Link>
                    <button type="button" className="button button-ghost" onClick={() => void handleSignOut()}>Выйти</button>
                </div>
            </header>
            <main id="main" tabIndex={-1}><LoadGate>{children}</LoadGate></main>
            <footer className="footer">
                <div className="container">
                    <p className="logo">КиноВечер</p>
                    <p>Личный каталог фильмов и сериалов. Ваши записи видите только вы.</p>
                </div>
            </footer>
        </div>
    )
}
