import { fetchWithTimeout } from './auth.js'
import { cached } from './cache.js'
import { wikidataApiUrl } from './config.js'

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

async function searchKinopoiskApi(titles: string[], year?: number): Promise<string | null> {
    const apiKey = process.env.KINOPOISK_API_KEY
    if (!apiKey) return null

    for (const rawTitle of titles) {
        const title = rawTitle.trim()
        if (!title) continue

        try {
            const query = new URLSearchParams({ keyword: title })
            const url = 'https://kinopoiskapiunofficial.tech' + '/api/v2.1/films/search-by-keyword?' + query.toString()
            const response = await fetchWithTimeout(url, {
                headers: {
                    'X-API-KEY': apiKey,
                    'Accept': 'application/json',
                },
                signal: AbortSignal.timeout(12000),
            })
            console.log('KP_API_DEBUG:', { title, status: response.status, hasKey: Boolean(apiKey) })


            if (!response.ok) continue

            const data = await response.json() as {
                films?: { filmId?: number; year?: string }[]
            }
            const films = data.films ?? []
            if (films.length === 0) continue

            const matched = year
                ? films.find((f) => Math.abs(Number(f.year) - year) <= 1) ?? films[0]
                : films[0]

            if (matched?.filmId) {
                return String(matched.filmId)
            }
        } catch {
            // Если первый вариант завис или упал — пробуем следующее название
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
        // 1. Пробуем Wikidata (в try/catch, чтобы её сбой не ломал второй шаг!)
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
            // Wikidata не ответила вовремя — спокойно идём дальше в API Кинопоиска
        }

        // 2. Ищем в API Кинопоиска сначала по русскому названию, затем по оригинальному
        const candidates = [title ?? '', originalTitle ?? ''].filter(Boolean)
        if (candidates.length > 0) {
            return await searchKinopoiskApi(candidates, year)
        }

        return null
    })
}
