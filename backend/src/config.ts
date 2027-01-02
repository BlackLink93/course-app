// Берёт обязательную настройку. Если её нет, сервер не запустится.
function requireEnv(name: string): string {
    const value = process.env[name]?.trim()
    if (!value) {
        throw new Error(`Не задана переменная ${name} в backend/.env`)
    }
    return value
}

export const supabaseUrl = requireEnv('SUPABASE_URL')
export const publishableKey = requireEnv('SUPABASE_PUBLISHABLE_KEY')
export const frontendOrigin = requireEnv('FRONTEND_ORIGIN')

// Порт и адрес задаёт хостинг. Локально — 3000.
export const port = Number(process.env.PORT ?? '3000')
if (!Number.isInteger(port) || port < 1) {
    throw new Error('PORT должен быть целым положительным числом')
}
export const host = process.env.HOST ?? '0.0.0.0'

// Ключ кинобазы TMDB. Необязательный: без него сайт работает, но сам постеры не ищет.
export const tmdbToken = process.env.TMDB_TOKEN?.trim() ?? ''
export const tmdbApiUrl = process.env.TMDB_API_URL ?? 'https://api.themoviedb.org/3'

// Открытая база Wikidata: по номеру TMDB подсказывает номер на Кинопоиске. Ключ не нужен.
export const wikidataApiUrl = process.env.WIKIDATA_API_URL ?? 'https://www.wikidata.org/w/api.php'

// Поиск фильмов: неофициальный API Кинопоиска.
export const kinopoiskApiUrl = process.env.KINOPOISK_API_URL ?? 'https://api.kinopoisk.dev'

// Ключ YouTube Data API. Необязательный: с ним русский трейлер ищем и на самом YouTube.
export const youtubeApiKey = process.env.YOUTUBE_API_KEY?.trim() ?? ''
export const youtubeApiUrl = process.env.YOUTUBE_API_URL ?? 'https://www.googleapis.com/youtube/v3'
