import { Component } from 'react'
import type { ReactNode } from 'react'

// Если страница сломалась, показываем понятный текст вместо пустого экрана.
export class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
    state = { failed: false }

    static getDerivedStateFromError() {
        return { failed: true }
    }

    render() {
        if (!this.state.failed) return this.props.children
        return (
            <main className="empty container" role="alert">
                <h1>Страница не открылась</h1>
                <p>Ваши записи на месте. Обновите страницу, обычно этого достаточно.</p>
                <button type="button" className="button" onClick={() => window.location.assign('/')}>
                    Открыть главную
                </button>
            </main>
        )
    }
}
