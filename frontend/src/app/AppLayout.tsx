import { useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import { Link, NavLink, useLocation, useNavigate } from 'react-router'
import { AlertsKeeper } from '../components/AlertsKeeper'
import { CommandPalette } from '../components/CommandPalette'
import { Icon } from '../components/Icon'
import type { IconName } from '../components/Icon'
import { LoadGate } from '../components/LoadGate'
import { PlayerHost } from '../components/PlayerDialog'
import { ReturnWatchDialog } from '../components/ReturnWatchDialog'
import { UpdateBar } from '../components/UpdateBar'
import { useTheme } from '../hooks/useTheme'
import { supabase } from '../lib/supabase'
import { useStore } from '../store/context'

// account — разделы личного кабинета, в демо их не показываем.
const links: { to: string; name: string; icon: IconName; account?: boolean }[] = [
    { to: '/', name: 'Главная', icon: 'home' },
    { to: '/media', name: 'Каталог', icon: 'film' },
    { to: '/tonight', name: 'На вечер', icon: 'dice' },
    { to: '/lists', name: 'Вместе', icon: 'users' },
    { to: '/stats', name: 'Статистика', icon: 'chart', account: true },
    { to: '/settings', name: 'Настройки', icon: 'settings', account: true },
]

function isTypingTarget(target: EventTarget | null): boolean {
    if (!(target instanceof HTMLElement)) return false
    const tag = target.tagName
    return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable
}

export function AppLayout({ children }: { children: ReactNode }) {
    const { isDemo, exitDemo, notify } = useStore()
    const { resolved, toggleTheme } = useTheme()
    const { pathname } = useLocation()
    const navigate = useNavigate()
    const [paletteOpen, setPaletteOpen] = useState(false)

    // Новая страница открывается сверху, а не там, где прокрутили прошлую.
    useEffect(() => { window.scrollTo(0, 0) }, [pathname])

    // Глобальные горячие клавиши: Ctrl+K / Cmd+K (поиск), / (поиск), N (новая запись).
    useEffect(() => {
        function onKeyDown(event: KeyboardEvent) {
            // code — сама клавиша, поэтому русская раскладка не мешает.
            if ((event.ctrlKey || event.metaKey) && event.code === 'KeyK') {
                event.preventDefault()
                setPaletteOpen((open) => !open && !document.querySelector('dialog[open]'))
                return
            }
            if (event.ctrlKey || event.metaKey || event.altKey || isTypingTarget(event.target)) return
            // Поверх страницы открыто окно — не уводим из него.
            if (document.querySelector('dialog[open]')) return
            if (event.key === '/' || (event.code === 'Slash' && !event.shiftKey)) {
                event.preventDefault()
                setPaletteOpen(true)
            } else if (event.code === 'KeyN' && pathname !== '/media/new') {
                event.preventDefault()
                navigate('/media/new')
            }
        }
        window.addEventListener('keydown', onKeyDown)
        return () => window.removeEventListener('keydown', onKeyDown)
    }, [navigate, pathname])

    async function handleSignOut() {
        if (isDemo) {
            exitDemo?.()
            navigate('/auth', { replace: true })
            return
        }
        // local — выход только из текущего браузера.
        const { error } = await supabase.auth.signOut({ scope: 'local' })
        if (error) notify('error', 'Не удалось выйти', 'Попробуйте ещё раз.')
    }

    return (
        <div className="app">
            <a className="skip" href="#main">К содержанию</a>
            {isDemo && (
                <div className="demo-banner" role="region" aria-label="Демо-режим">
                    <div className="container demo-banner-inner">
                        <span>Демо-режим: данные хранятся только в этом браузере.</span>
                        <button type="button" className="link" onClick={() => void handleSignOut()}>
                            Войти или создать аккаунт
                        </button>
                    </div>
                </div>
            )}
            <header className="header">
                <div className="container header-inner">
                    <Link to="/" className="logo">КиноВечер</Link>
                    <nav aria-label="Основное меню">
                        {links.filter((link) => !isDemo || !link.account).map((link) => (
                            <NavLink key={link.to} to={link.to} end={link.to === '/'}>
                                <Icon name={link.icon} /><span>{link.name}</span>
                            </NavLink>
                        ))}
                    </nav>
                    <button type="button" className="button button-ghost header-icon"
                        aria-label="Быстрый поиск (Ctrl+K)" title="Быстрый поиск (Ctrl+K)"
                        onClick={() => setPaletteOpen(true)}>
                        <Icon name="search" />
                    </button>
                    <button type="button" className="button button-ghost header-icon"
                        aria-label={resolved === 'dark' ? 'Включить светлую тему' : 'Включить вечернюю тему'}
                        title={resolved === 'dark' ? 'Светлая тема' : 'Вечерняя тема'}
                        onClick={toggleTheme}>
                        <Icon name={resolved === 'dark' ? 'sun' : 'moon'} />
                    </button>
                    <Link to="/media/new" className="button header-add" aria-label="Добавить запись (N)" title="Добавить запись (N)">
                        <Icon name="plus" />
                    </Link>
                    <button type="button" className="button button-ghost header-signout" onClick={() => void handleSignOut()}>
                        Выйти
                    </button>
                </div>
                <UpdateBar />
            </header>
            <main id="main" tabIndex={-1}><LoadGate>{children}</LoadGate></main>
            <footer className="footer">
                <div className="container">
                    <p className="logo">КиноВечер</p>
                    <p>Личный каталог фильмов и сериалов. Ваши записи видите только вы, подборку — ещё и те, кому вы дали ссылку, а общий список — его участники. Ссылки на фильмы, которые добавил владелец сайта, видят все пользователи.</p>
                </div>
            </footer>
            {paletteOpen && <CommandPalette onClose={() => setPaletteOpen(false)} />}
            <PlayerHost />
            <ReturnWatchDialog />
            <AlertsKeeper />
        </div>
    )
}
