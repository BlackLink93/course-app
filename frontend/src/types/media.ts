export type MediaKind = 'movie' | 'series'
export type WatchStatus = 'planned' | 'watching' | 'watched' | 'dropped'

// Просмотренные серии: { "1": [1, 2, 3] } — первый сезон, серии 1–3.
export type WatchedEpisodes = Record<string, number[]>

export type MediaItem = {
    id: string
    title: string
    originalTitle: string
    description: string
    kind: MediaKind
    status: WatchStatus
    year: number
    rating: number | null // оценка есть только после просмотра
    genre: string // основной id жанра из таблицы genres (в БД — genre_id)
    genreName: string // название основного жанра
    extraGenres: string[] // дополнительные жанры из media_entry_genres
    favorite: boolean
    note: string // личное впечатление
    watchedOn: string | null // день просмотра, 2026-12-29
    runtime: number | null // длительность фильма или серии, минуты
    position: number | null // на какой минуте остановился в фильме или текущей серии
    season: number | null
    episode: number | null // последняя просмотренная серия сезона
    seasonEpisodes: number | null // сколько серий в сезоне
    watchUrl: string | null // где смотреть: ссылка на видео или страницу фильма
    sourceId: string | null // номер на Кинопоиске: из него строим точную ссылку
    episodes: WatchedEpisodes // галочки просмотренных серий
    posterPath: string | null // свой файл в закрытом хранилище posters
    tmdbPoster: string | null // имя картинки в кинобазе TMDB
    tmdbId: number | null // id в кинобазе TMDB
    tmdbRating: number | null // рейтинг TMDB (0–10)
    director: string // режиссёр или шоураннер
    cast: string // главные актёры
    rewatchCount: number // сколько раз пересматривали
    createdAt: string
    updatedAt: string
}

// То, что заполняет человек в форме.
export type MediaDraft = Omit<MediaItem,
    'id' | 'genreName' | 'posterPath' | 'createdAt' | 'updatedAt'>

// Частичное изменение записи, например только отметка «избранное».
export type MediaPatch = Partial<MediaDraft & Pick<MediaItem, 'posterPath'>>

// Личная подборка пользователя.
export type Collection = {
    id: string
    name: string
    description: string
    mediaIds: string[]
    shareToken: string | null
    shareNotes: boolean
    createdAt: string
}

export type CollectionDraft = {
    name: string
    description: string
}

export type SharedMediaItem = {
    id: string
    title: string
    originalTitle: string
    description: string
    kind: MediaKind
    status: WatchStatus
    year: number
    rating: number | null
    tmdbRating: number | null
    genre: string
    genreName: string
    runtime: number | null
    director: string
    tmdbPoster: string | null
    favorite: boolean
    note: string
}

export type SharedCollection = {
    name: string
    description: string
    shareNotes: boolean
    items: SharedMediaItem[]
}

// Состояние загрузки личного списка из Supabase.
export type ItemsLoad =
    | { status: 'loading' }
    | { status: 'error'; message: string }
    | { status: 'success' }
