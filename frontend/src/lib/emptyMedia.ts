import type { MediaDraft } from '../types/media'

// Пустая запись: с неё начинается форма.
export const emptyMedia: MediaDraft = {
    title: '',
    originalTitle: '',
    description: '',
    kind: 'movie',
    status: 'planned',
    year: new Date().getFullYear(),
    rating: null,
    genre: '',
    extraGenres: [],
    favorite: false,
    note: '',
    watchedOn: null,
    runtime: null,
    position: null,
    season: null,
    episode: null,
    seasonEpisodes: null,
    watchUrl: null,
    tmdbPoster: null,
    tmdbId: null,
    tmdbRating: null,
    director: '',
    cast: '',
    rewatchCount: 0,
}
