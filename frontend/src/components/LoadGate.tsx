import type { ReactNode } from 'react'
import { useStore } from '../store/context'

// Пока каталог читается, показывает заготовки карточек, при ошибке — кнопку повтора.
export function LoadGate({ children }: { children: ReactNode }) {
    const { load, reload } = useStore()

    if (load.status === 'error') {
        return (
            <div className="empty container">
                <h2>Каталог не загрузился</h2>
                <p role="alert">{load.message}</p>
                <button type="button" className="button" onClick={reload}>Повторить</button>
            </div>
        )
    }
    if (load.status === 'loading') {
        return (
            <div className="container section">
                <p role="status" className="visually-hidden">Загружаем каталог…</p>
                <div className="grid" aria-hidden="true">
                    {Array.from({ length: 10 }, (_, index) => <div key={index} className="skeleton" />)}
                </div>
            </div>
        )
    }
    return children
}
