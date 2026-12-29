import { useEffect, useState } from 'react'
import type { Genre } from '../types/genre'
import { errorText } from '../lib/text'
import { getGenres } from '../services/genres'

type GenresLoad =
    | { status: 'loading' }
    | { status: 'error'; message: string }
    | { status: 'success'; data: Genre[] }

// attempt меняется при нажатии «Повторить», и справочник читается заново.
export function useGenres(attempt: number) {
    const [load, setLoad] = useState<GenresLoad>({ status: 'loading' })

    useEffect(() => {
        const controller = new AbortController()
        let active = true
        getGenres(controller.signal)
            .then((data) => {
                if (active) setLoad({ status: 'success', data })
            })
            .catch((error: unknown) => {
                if (active) setLoad({ status: 'error', message: errorText(error, 'Не удалось загрузить жанры.') })
            })

        return () => {
            active = false
            controller.abort()
        }
    }, [attempt])

    return { load }
}
