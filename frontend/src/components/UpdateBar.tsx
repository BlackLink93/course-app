import { useEffect, useState } from 'react'

const checkEveryMs = 5 * 60_000
const mainFile = /\/assets\/index-[\w-]+\.js/

// Вкладка может быть открыта со вчерашнего дня, а сайт за это время обновился.
// Сравниваем главный файл страницы со свежим и предлагаем обновить. Сами не перезагружаем:
// в форме может быть несохранённый текст.
export function UpdateBar() {
    const [outdated, setOutdated] = useState(false)

    useEffect(() => {
        const current = document.querySelector<HTMLScriptElement>('script[type=module][src]')?.src.match(mainFile)?.[0]
        if (!current || outdated) return
        let checkedAt = Date.now()
        async function check() {
            if (document.visibilityState !== 'visible' || Date.now() - checkedAt < checkEveryMs) return
            checkedAt = Date.now()
            try {
                const response = await fetch('/index.html', { cache: 'no-store' })
                const fresh = response.ok ? (await response.text()).match(mainFile)?.[0] : undefined
                if (fresh && fresh !== current) setOutdated(true)
            } catch {
                // Нет интернета — проверим в следующий раз.
            }
        }
        const timer = setInterval(() => void check(), 60_000)
        const onVisible = () => void check()
        document.addEventListener('visibilitychange', onVisible)
        return () => {
            clearInterval(timer)
            document.removeEventListener('visibilitychange', onVisible)
        }
    }, [outdated])

    if (!outdated) return null
    return (
        <div className="update-bar" role="status">
            <p>Вышла новая версия сайта.</p>
            <button type="button" className="button button-small" onClick={() => window.location.reload()}>Обновить</button>
        </div>
    )
}
