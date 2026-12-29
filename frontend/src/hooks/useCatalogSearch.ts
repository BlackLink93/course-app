import { useEffect, useState } from 'react'
import { searchCatalog } from '../services/catalog'
import type { CatalogItem } from '../services/catalog'

type Result = { query: string; items: CatalogItem[] }

// Подсказки по названию. Ждём паузу в наборе, чтобы не искать на каждую букву.
export function useCatalogSearch(text: string, enabled = true): { items: CatalogItem[]; searching: boolean } {
    const query = text.trim()
    const [result, setResult] = useState<Result>({ query: '', items: [] })

    useEffect(() => {
        if (!enabled || query.length < 2) return
        let active = true
        const timer = setTimeout(() => {
            // Подсказки — удобство: если они не пришли, фильм можно ввести самому.
            searchCatalog(query)
                .then((items) => { if (active) setResult({ query, items }) })
                .catch(() => { if (active) setResult({ query, items: [] }) })
        }, 450)
        return () => {
            active = false
            clearTimeout(timer)
        }
    }, [query, enabled])

    // Пока ищем следующее, прежние подсказки остаются на месте и не мигают.
    const idle = !enabled || query.length < 2
    return { items: idle ? [] : result.items, searching: !idle && result.query !== query }
}
