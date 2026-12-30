// Лёгкий кэш ответов открытых баз в памяти сервера. Личных данных в нём нет.
type CacheEntry = { value: unknown; expiresAt: number }
const cache = new Map<string, CacheEntry>()
const maxCacheEntries = 500

export function clearCache(): void {
    cache.clear()
}

export async function cached<T>(key: string, ttlMs: number, load: () => Promise<T>): Promise<T> {
    const now = Date.now()
    const hit = cache.get(key)
    if (hit && hit.expiresAt > now) return hit.value as T
    const value = await load()
    if (cache.size >= maxCacheEntries) {
        const oldest = cache.keys().next().value
        if (oldest !== undefined) cache.delete(oldest)
    }
    cache.set(key, { value, expiresAt: now + ttlMs })
    return value
}
