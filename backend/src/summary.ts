// Запись, нужная для расчёта. Имена как в базе.
export type SummaryMedia = {
    id: string
    title: string
    kind: 'movie' | 'series'
    status: 'planned' | 'watching' | 'watched' | 'dropped'
    rating: number | null
    favorite: boolean
    runtime_min: number | null
    watched_on: string | null
    episode?: number | null
    season_episodes?: number | null
    rewatch_count?: number
    genres: { id: string; name: string } | null
    media_entry_genres?: { genres: { id: string; name: string } | null }[]
}

// Результат расчёта.
export type MediaSummary = {
    total: number
    watched: number
    watching: number
    planned: number
    dropped: number
    favorites: number
    rewatches: number
    watchedWithoutDate: number
    averageRating: number | null
    // Минуты просмотренных фильмов, у которых указана длительность.
    movieMinutes: number
    // Просмотренные серии и ориентировочные минуты сериалов.
    seriesEpisodes: number
    seriesMinutes: number
    totalMinutes: number
    // Сколько раз поставлена каждая оценка: ratings[0] — единицы, ratings[9] — десятки.
    ratings: number[]
    genres: { id: string; name: string; watched: number; averageRating: number | null }[]
    // Просмотры по месяцам, ключ вида 2026-12.
    months: Record<string, number>
    best: { id: string; title: string; rating: number }[]
}

function average(values: number[]): number | null {
    if (values.length === 0) return null
    const sum = values.reduce((total, value) => total + value, 0)
    return Math.round((sum / values.length) * 10) / 10
}

export function calculateMediaSummary(items: SummaryMedia[]): MediaSummary {
    const watched = items.filter((item) => item.status === 'watched')
    const rated = watched.filter((item) => item.rating !== null) as
        (SummaryMedia & { rating: number })[]

    const ratings = Array<number>(10).fill(0)
    for (const item of rated) ratings[item.rating - 1] += 1

    const months: Record<string, number> = {}
    let watchedWithoutDate = 0
    for (const item of watched) {
        if (!item.watched_on) {
            watchedWithoutDate += 1
            continue
        }
        const month = item.watched_on.slice(0, 7)
        months[month] = (months[month] ?? 0) + 1
    }

    const genres = new Map<string, { id: string; name: string; watched: number; ratings: number[] }>()
    for (const item of watched) {
        const entryGenres = new Map<string, { id: string; name: string }>()
        if (item.genres) entryGenres.set(item.genres.id, item.genres)
        for (const extra of item.media_entry_genres ?? []) {
            if (extra.genres) entryGenres.set(extra.genres.id, extra.genres)
        }
        for (const g of entryGenres.values()) {
            const genre = genres.get(g.id) ?? { ...g, watched: 0, ratings: [] }
            genre.watched += 1
            if (item.rating !== null) genre.ratings.push(item.rating)
            genres.set(g.id, genre)
        }
    }

    const movieMinutes = watched
        .filter((item) => item.kind === 'movie')
        .reduce((sum, item) => sum + (item.runtime_min ?? 0), 0)

    let seriesEpisodes = 0
    let seriesMinutes = 0
    for (const item of items) {
        if (item.kind !== 'series') continue
        if (item.status !== 'watched' && item.status !== 'watching') continue
        const episodes = item.status === 'watched'
            ? (item.episode ?? item.season_episodes ?? 0)
            : (item.episode ?? 0)
        if (episodes > 0) {
            seriesEpisodes += episodes
            if (item.runtime_min) seriesMinutes += episodes * item.runtime_min
        }
    }

    return {
        total: items.length,
        watched: watched.length,
        watching: items.filter((item) => item.status === 'watching').length,
        planned: items.filter((item) => item.status === 'planned').length,
        dropped: items.filter((item) => item.status === 'dropped').length,
        favorites: items.filter((item) => item.favorite).length,
        rewatches: items.reduce((sum, item) => sum + (item.rewatch_count ?? 0), 0),
        watchedWithoutDate,
        averageRating: average(rated.map((item) => item.rating)),
        movieMinutes,
        seriesEpisodes,
        seriesMinutes,
        totalMinutes: movieMinutes + seriesMinutes,
        ratings,
        genres: [...genres.values()]
            .map((genre) => ({
                id: genre.id,
                name: genre.name,
                watched: genre.watched,
                averageRating: average(genre.ratings),
            }))
            .sort((a, b) => b.watched - a.watched || a.name.localeCompare(b.name, 'ru')),
        months,
        best: [...rated]
            .sort((a, b) => b.rating - a.rating || a.title.localeCompare(b.title, 'ru'))
            .slice(0, 5)
            .map(({ id, title, rating }) => ({ id, title, rating })),
    }
}
