import { fetchWithTimeout } from './auth.js'
import { cached } from './cache.js'
import { wikidataApiUrl } from './config.js'

// Номер фильма на Кинопоиске берём из открытой базы Wikidata: там рядом записаны
// номера TMDB и Кинопоиска. Туда уходит только номер TMDB, данных о человеке нет.
// Свойства: P2603 — Кинопоиск, P4947 — фильм в TMDB, P4983 — сериал в TMDB.
type Claim = { rank?: string; mainsnak?: { datavalue?: { value?: unknown } } }

const ttlMs = 24 * 60 * 60 * 1000

async function wikidata<T>(params: Record<string, string>): Promise<T> {
    const query = new URLSearchParams({ format: 'json', ...params })
    const response = await fetchWithTimeout(`${wikidataApiUrl}?${query}`, {
        headers: { Accept: 'application/json', 'User-Agent': 'movie-catalog/1.0' },
        signal: AbortSignal.timeout(5000),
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

export async function findKinopoiskId(kind: 'movie' | 'series', tmdbId: number): Promise<string | null> {
    return cached(`kinopoisk:${kind}:${tmdbId}`, ttlMs, async () => {
        const property = kind === 'movie' ? 'P4947' : 'P4983'
        const { query } = await wikidata<{ query?: { search?: { title: string }[] } }>({
            action: 'query', list: 'search', srlimit: '1', srsearch: `haswbstatement:${property}=${tmdbId}`,
        })
        const entity = query?.search?.[0]?.title
        if (!entity || !/^Q\d+$/.test(entity)) return null
        const { claims } = await wikidata<{ claims?: { P2603?: Claim[] } }>({
            action: 'wbgetclaims', entity, property: 'P2603',
        })
        return pickKinopoiskId(claims?.P2603 ?? [])
    })
}
