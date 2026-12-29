import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router'
import '@fontsource-variable/inter/index.css'
import './index.css'
import App from './App.tsx'
import { ErrorBoundary } from './app/ErrorBoundary.tsx'

// После обновления сайта старая вкладка не найдёт прежние файлы страниц.
// Один раз перезагружаем её, чтобы открылась новая версия.
window.addEventListener('vite:preloadError', (event) => {
    const key = 'kinovecher-reload'
    try {
        if (Date.now() - Number(sessionStorage.getItem(key) ?? 0) < 30_000) return
        sessionStorage.setItem(key, String(Date.now()))
    } catch {
        return
    }
    event.preventDefault()
    window.location.reload()
})

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
    window.addEventListener('load', () => {
        void navigator.serviceWorker.register('/sw.js').catch(() => undefined)
    })
}

createRoot(document.getElementById('root')!).render(
    <StrictMode>
        <BrowserRouter>
            <ErrorBoundary><App /></ErrorBoundary>
        </BrowserRouter>
    </StrictMode>,
)
