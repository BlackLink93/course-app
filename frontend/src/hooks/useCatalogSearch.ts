import { useEffect, useState } from 'react'
import { searchCatalog } from '../services/catalog'
import type { CatalogItem } from '../services/catalog'

type Result = { query: string; items: CatalogItem[] }

// Подсказки по названию. Ждём паузу в наборе, чтобы не искать на каждую букву.
export function useCatalogSearch(text: string, accessToken: string): CatalogItem[] {
    const query = text.trim()
    const [result, setResult] = useState<Result>({ query: '', items: [] })

    useEffect(() => {
        if (query.length < 2) return
        let active = true
        const timer = setTimeout(() => {
            // Подсказки — удобство: если они не пришли, фильм можно ввести самому.
            searchCatalog(query, accessToken)
                .then((items) => { if (active) setResult({ query, items }) })
                .catch(() => undefined)
        }, 450)
        return () => {
            active = false
            clearTimeout(timer)
        }
    }, [query, accessToken])

    // Пока ищем следующее, прежние подсказки остаются на месте и не мигают.
    return query.length < 2 ? [] : result.items
}
