import { fetchWithTimeout } from './auth.js'
import { cached } from './cache.js'
import { wikidataApiUrl } from './config.js'

type Claim = { rank?: string; mainsnak?: { datavalue?: { value?: unknown } } }

const ttlMs = 24 * 60 * 60 * 1000

async function wikidata<T>(params: Record<string, string>): Promise<T> {
    const query = new URLSearchParams({ format: 'json', ...params })
    const response = await fetchWithTimeout(`${wikidataApiUrl}?${query}`, {
        headers: { Accept: 'application/json', 'User-Agent': 'movie-catalog/1.0' },
        signal: AbortSignal.timeout(8000),
    })
    if (!response.ok) throw new Error(`Wikidata: код ${response.status}`)
    const body = await response.json() as T & { error?: { code?: string } }
    if (body.error) throw new Error(`Wikidata: ${body.error.code}`)
    return body
}

export function pickKinopoiskId(claims: Claim[]): string | null {
    const values = claims
        .filter((claim) => claim.rank !== 'deprecated')
        .sort((a, b) => Number(b.rank === 'preferred') - Number(a.rank === 'preferred'))
        .map((claim) => claim.mainsnak?.datavalue?.value)
    return values.find((value): value is string =>
        typeof value === 'string' && /^[1-9]\d{0,9}$/.test(value)) ?? null
}

async function searchWikidataByTitle(titles: string[], year?: number): Promise<string | null> {
    for (const rawTitle of titles) {
        const title = rawTitle.trim()
        if (!title) continue

        for (const lang of ['ru', 'en']) {
            try {
                const { search } = await wikidata<{
                    search?: { id: string; description?: string }[]
                }>({
                    action: 'wbsearchentities',
                    search: title,
                    language: lang,
                    uselang: lang,
                    limit: '5',
                })

                const candidates = (search ?? []).filter((item) => /^Q\d+$/.test(item.id))
                if (year) {
                    candidates.sort((a, b) => {
                        const aHasYear = a.description?.includes(String(year)) ? 1 : 0
                        const bHasYear = b.description?.includes(String(year)) ? 1 : 0
                        return bHasYear - aHasYear
                    })
                }

                // Проверяем по очереди (первые 3 варианта), чтобы Wikidata не блокировала запросы
                for (const item of candidates.slice(0, 3)) {
                    const { claims } = await wikidata<{ claims?: { P2603?: Claim[] } }>({
                        action: 'wbgetclaims', entity: item.id, property: 'P2603',
                    })
                    const kpId = pickKinopoiskId(claims?.P2603 ?? [])
                    if (kpId) return kpId
                }
            } catch {
                // Идём дальше к следующему языку или названию
            }
        }
    }
    return null
}

export async function findKinopoiskId(
    kind: 'movie' | 'series',
    tmdbId: number,
    title?: string,
    year?: number,
    originalTitle?: string
): Promise<string | null> {
    return cached(`kinopoisk:${kind}:${tmdbId}`, ttlMs, async () => {
        // 1. Точный поиск в Wikidata по номеру TMDB
        try {
            const property = kind === 'movie' ? 'P4947' : 'P4983'
            const { query } = await wikidata<{ query?: { search?: { title: string }[] } }>({
                action: 'query', list: 'search', srlimit: '1', srsearch: `haswbstatement:${property}=${tmdbId}`,
            })
            const entity = query?.search?.[0]?.title
            if (entity && /^Q\d+$/.test(entity)) {
                const { claims } = await wikidata<{ claims?: { P2603?: Claim[] } }>({
                    action: 'wbgetclaims', entity, property: 'P2603',
                })
                const wikiId = pickKinopoiskId(claims?.P2603 ?? [])
                if (wikiId) return wikiId
            }
        } catch {
            // Идём дальше
        }

        // 2. Поиск по русскому и оригинальному названию + году в Wikidata
        const candidates = [title ?? '', originalTitle ?? ''].filter(Boolean)
        if (candidates.length > 0) {
            return await searchWikidataByTitle(candidates, year)
        }

        return null
    })
}
