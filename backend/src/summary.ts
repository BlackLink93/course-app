// Запись, нужная для расчёта: только статус и оценка.
export type SummaryMedia = {
    status: 'planned' | 'watching' | 'watched'
    rating: number
}

// Результат расчёта.
export type MediaSummary = {
    total: number
    watched: number
    averageRating: number | null
}

export function calculateMediaSummary(items: SummaryMedia[]): MediaSummary {
    const watchedItems = items.filter((item) => item.status === 'watched')
    const ratingSum = watchedItems.reduce((sum, item) => sum + item.rating, 0)

    return {
        total: items.length,
        watched: watchedItems.length,
        averageRating: watchedItems.length === 0
            ? null
            : Math.round((ratingSum / watchedItems.length) * 10) / 10,
    }
}