import type { MediaItem, MediaPatch, WatchedEpisodes } from '../types/media'

type SeriesState = Pick<MediaItem, 'kind' | 'status' | 'season' | 'episode' | 'seasonEpisodes' | 'episodes'>

function range(count: number): number[] {
    return Array.from({ length: Math.max(count, 0) }, (_, index) => index + 1)
}

// Просмотренные серии. У старых записей галочек нет: берём «сезон 2, серия 5» как первые пять серий.
export function getWatched({ season, episode, episodes }: Pick<SeriesState, 'season' | 'episode' | 'episodes'>): WatchedEpisodes {
    if (Object.keys(episodes).length > 0) return episodes
    return season && episode ? { [season]: range(episode) } : {}
}

export function setSeason(watched: WatchedEpisodes, season: number, list: number[]): WatchedEpisodes {
    const next: WatchedEpisodes = { ...watched, [season]: [...new Set(list)].sort((a, b) => a - b) }
    if (next[season].length === 0) delete next[season]
    return next
}

// Галочки → «где остановился»: последняя отмеченная серия самого позднего сезона.
export function episodesPatch(item: SeriesState, watched: WatchedEpisodes, counts: Record<string, number>): MediaPatch {
    const season = Math.max(0, ...Object.keys(watched).map(Number))
    const episode = season ? watched[season].at(-1)! : 0
    const total = counts[season || 1] ?? (item.season === season ? item.seasonEpisodes : null)
    const started = season > 0 && (item.status === 'planned' || item.status === 'dropped')
    return {
        episodes: watched,
        season: season || 1,
        episode,
        seasonEpisodes: total !== null && total >= episode ? total : null,
        ...(started && { status: 'watching' }),
    }
}

// Обратная связь: кнопка «+1 серия» и форма меняют номер серии, а галочки идут за ним.
export function withEpisodes(item: SeriesState, patch: MediaPatch): MediaPatch {
    if (item.kind !== 'series' || patch.season === undefined && patch.episode === undefined) return patch
    const season = patch.season === undefined ? item.season : patch.season
    const episode = patch.episode === undefined ? item.episode : patch.episode
    if (season === item.season && episode === item.episode) return patch
    if (patch.episodes !== undefined && patch.episodes !== item.episodes) return patch
    const watched = getWatched(item)
    if (!season) return { ...patch, episodes: watched }
    const last = episode ?? 0
    const same = season === item.season
    // В том же сезоне «+1 серия» добавляет только новую, а меньший номер снимает лишние галочки.
    const kept = (watched[season] ?? []).filter((number) => !same || number <= last)
    const added = range(last).filter((number) => !same || number > (item.episode ?? 0))
    return { ...patch, episodes: setSeason(watched, season, [...kept, ...added]) }
}

// Правка записи целиком: галочки идут за номером серии, а минута новой серии или новой ссылки начинается с нуля.
export function withProgress(item: SeriesState & Pick<MediaItem, 'watchUrl'>, patch: MediaPatch): MediaPatch {
    const next = withEpisodes(item, patch)
    const moved = item.kind === 'series' && patch.position === undefined &&
        (['season', 'episode', 'watchUrl'] as const).some((name) => patch[name] !== undefined && patch[name] !== item[name])
    return moved ? { ...next, position: null } : next
}

export function countWatched(episodes: WatchedEpisodes): number {
    return Object.values(episodes).reduce((sum, list) => sum + list.length, 0)
}
