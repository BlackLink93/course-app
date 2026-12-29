export type MediaKind = 'movie' | 'series'
export type WatchStatus = 'planned' | 'watching' | 'watched'

export type MediaItem = {
    id: string
    title: string
    description: string
    kind: MediaKind
    status: WatchStatus
    year: number
    rating: number | null // оценка есть только после просмотра
    genre: string // id жанра из таблицы genres в Supabase (в БД — genre_id)
    genreName: string // название жанра, приходит из базы вместе с записью
    favorite: boolean
    note: string // личное впечатление
    watchedOn: string | null // день просмотра, 2026-12-29
    runtime: number | null // длительность фильма или серии, минуты
    position: number | null // на какой минуте остановился (для фильма)
    season: number | null
    episode: number | null // последняя просмотренная серия сезона
    seasonEpisodes: number | null // сколько серий в сезоне
    watchUrl: string | null // где смотреть: ссылка на фильм в онлайн-кинотеатре
    posterPath: string | null // свой файл в закрытом хранилище posters
    tmdbPoster: string | null // имя картинки в кинобазе TMDB
    createdAt: string
    updatedAt: string
}

// То, что заполняет человек в форме.
export type MediaDraft = Omit<MediaItem,
    'id' | 'genreName' | 'posterPath' | 'createdAt' | 'updatedAt'>

// Частичное изменение записи, например только отметка «избранное».
export type MediaPatch = Partial<MediaDraft & Pick<MediaItem, 'posterPath'>>

// Состояние загрузки личного списка из Supabase.
export type ItemsLoad =
    | { status: 'loading' }
    | { status: 'error'; message: string }
    | { status: 'success' }
