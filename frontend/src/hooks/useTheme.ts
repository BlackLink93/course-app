import { useEffect, useSyncExternalStore } from 'react'

export type Theme = 'auto' | 'light' | 'dark'

const storageKey = 'kinovecher-theme'
const listeners = new Set<() => void>()

function readTheme(): Theme {
    try {
        const saved = localStorage.getItem(storageKey)
        return saved === 'light' || saved === 'dark' ? saved : 'auto'
    } catch {
        return 'auto'
    }
}

let currentTheme: Theme = readTheme()

function applyTheme(theme: Theme) {
    if (theme === 'auto') delete document.documentElement.dataset.theme
    else document.documentElement.dataset.theme = theme
}

function subscribe(listener: () => void) {
    listeners.add(listener)
    return () => { listeners.delete(listener) }
}

function setGlobalTheme(theme: Theme) {
    currentTheme = theme
    applyTheme(theme)
    try {
        localStorage.setItem(storageKey, theme)
    } catch {
        // Память браузера закрыта: тема просто не запомнится.
    }
    for (const listener of listeners) listener()
}

function getSystemDark(): boolean {
    return typeof window !== 'undefined' &&
        window.matchMedia?.('(prefers-color-scheme: dark)').matches
}

export function useTheme() {
    const theme = useSyncExternalStore(subscribe, () => currentTheme, () => 'auto' as Theme)

    useEffect(() => {
        applyTheme(theme)
    }, [theme])

    const resolved: 'light' | 'dark' = theme === 'auto'
        ? (getSystemDark() ? 'dark' : 'light')
        : theme

    function toggleTheme() {
        setGlobalTheme(resolved === 'dark' ? 'light' : 'dark')
    }

    return { theme, resolved, setTheme: setGlobalTheme, toggleTheme }
}
