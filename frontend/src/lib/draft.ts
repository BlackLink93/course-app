import type { CatalogDetails } from '../services/catalog'
import type { MediaDraft } from '../types/media'
import { emptyMedia } from './emptyMedia'

// Фильм из кинобазы → новая запись «Буду смотреть».
export function plannedDraft(details: CatalogDetails, fallbackGenre: string, note = ''): MediaDraft {
    const genre = details.genre ?? fallbackGenre
    return {
        ...emptyMedia,
        title: details.title.slice(0, 150),
        originalTitle: details.originalTitle.slice(0, 150),
        description: details.description,
        kind: details.kind,
        year: details.year ?? emptyMedia.year,
        genre,
        extraGenres: details.genres.filter((id) => id !== genre).slice(0, 5),
        note,
        runtime: details.runtime,
        seasonEpisodes: details.seasons[1] ?? null,
        tmdbPoster: details.poster,
        tmdbId: details.id,
        sourceId: details.kinopoiskId,
        tmdbRating: details.tmdbRating,
        director: details.director,
        cast: details.cast,
    }
}
