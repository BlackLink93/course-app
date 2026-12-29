import { useEffect, useState } from 'react'

// true, если действие идёт дольше 4 секунд: скорее всего, просыпается сервер.
export function useSlow(pending: boolean): boolean {
    const [slow, setSlow] = useState(false)

    useEffect(() => {
        if (!pending) return
        const timer = setTimeout(() => setSlow(true), 4000)
        return () => {
            clearTimeout(timer)
            setSlow(false)
        }
    }, [pending])

    return slow
}
