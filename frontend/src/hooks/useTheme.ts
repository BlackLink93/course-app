import { useEffect, useState } from 'react'

export type Theme = 'auto' | 'light' | 'dark'

const storageKey = 'kinovecher-theme'

function readTheme(): Theme {
    try {
        const saved = localStorage.getItem(storageKey)
        return saved === 'light' || saved === 'dark' ? saved : 'auto'
    } catch {
        return 'auto'
    }
}

export function useTheme() {
    const [theme, setTheme] = useState<Theme>(readTheme)

    useEffect(() => {
        if (theme === 'auto') delete document.documentElement.dataset.theme
        else document.documentElement.dataset.theme = theme
        try {
            localStorage.setItem(storageKey, theme)
        } catch {
            // Память браузера закрыта: тема просто не запомнится.
        }
    }, [theme])

    return { theme, setTheme }
}
