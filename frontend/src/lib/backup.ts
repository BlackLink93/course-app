import type { Collection, MediaItem, MediaKind } from '../types/media'

// Поля, которые попадают в резервную копию. Постеров и id в ней нет.
const backupFields = [
    'title', 'originalTitle', 'description', 'kind', 'status', 'year', 'rating', 'genre',
    'extraGenres', 'favorite', 'note', 'watchedOn', 'runtime', 'position', 'season',
    'episode', 'seasonEpisodes', 'watchUrl', 'streamUrl', 'sourceId', 'tmdbPoster', 'tmdbId', 'tmdbRating',
    'director', 'cast', 'rewatchCount',
] as const

const maxCollections = 200

type EntryKey = Pick<MediaItem, 'title' | 'year' | 'kind'>

export type SavedCollection = { name: string; description: string; items: EntryKey[] }

// Id после загрузки копии будут другими, поэтому фильм узнаём по названию, году и типу.
export function entryKey({ title, year, kind }: EntryKey): string {
    return `${title.trim().toLowerCase()}|${year}|${kind}`
}

// Публичные ссылки подборок в файл не пишем: файл могут переслать другому.
export function buildBackup(items: MediaItem[], collections: Collection[]) {
    const byId = new Map(items.map((item) => [item.id, item]))
    return {
        version: 3,
        items: items.map((item) =>
            Object.fromEntries(backupFields.map((name) => [name, item[name]]))),
        collections: collections.map(({ name, description, mediaIds }) => ({
            name,
            description,
            items: mediaIds.flatMap((id) => {
                const item = byId.get(id)
                return item ? [{ title: item.title, year: item.year, kind: item.kind }] : []
            }),
        })),
    }
}

// Читает подборки из файла. В старых копиях их нет, негодные строки пропускаем.
export function parseCollections(value: unknown): SavedCollection[] {
    if (!Array.isArray(value)) return []
    const result: SavedCollection[] = []
    for (const entry of value.slice(0, maxCollections) as Record<string, unknown>[]) {
        const name = typeof entry?.name === 'string' ? entry.name.trim().slice(0, 80) : ''
        if (name === '') continue
        const description = typeof entry.description === 'string'
            ? entry.description.trim().slice(0, 300) : ''
        const items = Array.isArray(entry.items) ? entry.items as Record<string, unknown>[] : []
        result.push({
            name,
            description,
            items: items.flatMap((item) =>
                typeof item?.title === 'string' && typeof item.year === 'number' &&
                (item.kind === 'movie' || item.kind === 'series')
                    ? [{ title: item.title, year: item.year, kind: item.kind as MediaKind }] : []),
        })
    }
    return result
}

// Какие записи каталога нужно добавить в подборку, чтобы она стала как в файле.
export function missingMediaIds(saved: SavedCollection, items: MediaItem[], existing: string[]): string[] {
    const idByKey = new Map(items.map((item) => [entryKey(item), item.id]))
    const present = new Set(existing)
    return [...new Set(saved.items.flatMap((item) => idByKey.get(entryKey(item)) ?? []))]
        .filter((id) => !present.has(id))
}
