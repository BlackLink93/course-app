// Запись, нужная для расчёта. Имена как в базе.
export type SummaryMedia = {
    id: string
    title: string
    kind: 'movie' | 'series'
    status: 'planned' | 'watching' | 'watched'
    rating: number | null
    favorite: boolean
    runtime_min: number | null
    watched_on: string | null
    genres: { id: string; name: string } | null
}

// Результат расчёта.
export type MediaSummary = {
    total: number
    watched: number
    watching: number
    planned: number
    favorites: number
    averageRating: number | null
    // Минуты просмотренных фильмов, у которых указана длительность.
    movieMinutes: number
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
    for (const item of watched) {
        if (!item.watched_on) continue
        const month = item.watched_on.slice(0, 7)
        months[month] = (months[month] ?? 0) + 1
    }

    const genres = new Map<string, { id: string; name: string; watched: number; ratings: number[] }>()
    for (const item of watched) {
        if (!item.genres) continue
        const genre = genres.get(item.genres.id) ?? { ...item.genres, watched: 0, ratings: [] }
        genre.watched += 1
        if (item.rating !== null) genre.ratings.push(item.rating)
        genres.set(genre.id, genre)
    }

    return {
        total: items.length,
        watched: watched.length,
        watching: items.filter((item) => item.status === 'watching').length,
        planned: items.filter((item) => item.status === 'planned').length,
        favorites: items.filter((item) => item.favorite).length,
        averageRating: average(rated.map((item) => item.rating)),
        movieMinutes: watched
            .filter((item) => item.kind === 'movie')
            .reduce((sum, item) => sum + (item.runtime_min ?? 0), 0),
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
