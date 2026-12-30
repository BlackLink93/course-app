import { maxYear, minYear } from './text'
import type { MediaDraft, MediaKind, WatchStatus } from '../types/media'

// Маппинг русских и английских названий жанров в id справочника public.genres.
const genreAliases: Record<string, string> = {
    // Русские
    'боевик': 'action',
    'приключения': 'adventure',
    'мультфильм': 'animation',
    'анимация': 'animation',
    'аниме': 'animation',
    'комедия': 'comedy',
    'криминал': 'crime',
    'детектив': 'detective',
    'документальный': 'documentary',
    'драма': 'drama',
    'семейный': 'family',
    'фэнтези': 'fantasy',
    'история': 'history',
    'исторический': 'history',
    'биография': 'history',
    'ужасы': 'horror',
    'мелодрама': 'romance',
    'фантастика': 'sci-fi',
    'научная фантастика': 'sci-fi',
    'триллер': 'thriller',
    'военный': 'war',
    // Английские (IMDb / Letterboxd)
    action: 'action',
    adventure: 'adventure',
    animation: 'animation',
    comedy: 'comedy',
    crime: 'crime',
    mystery: 'detective',
    documentary: 'documentary',
    drama: 'drama',
    family: 'family',
    fantasy: 'fantasy',
    history: 'history',
    biography: 'history',
    horror: 'horror',
    romance: 'romance',
    'sci-fi': 'sci-fi',
    'science fiction': 'sci-fi',
    thriller: 'thriller',
    war: 'war',
}

// Excel в русской Windows сохраняет CSV в windows-1251, остальные — в UTF-8.
export function decodeCsv(bytes: ArrayBuffer): string {
    try {
        return new TextDecoder('utf-8', { fatal: true }).decode(bytes)
    } catch {
        return new TextDecoder('windows-1251').decode(bytes)
    }
}

function detectDelimiter(headerLine: string): string {
    let commas = 0
    let semicolons = 0
    let inQuotes = false
    for (const ch of headerLine) {
        if (ch === '"') inQuotes = !inQuotes
        else if (!inQuotes && ch === ',') commas += 1
        else if (!inQuotes && ch === ';') semicolons += 1
    }
    return semicolons > commas ? ';' : ','
}

// RFC 4180 CSV-парсер: поддерживает кавычки, экранирование "" и переносы внутри ячеек.
function parseCsvRows(text: string): string[][] {
    const clean = text.replace(/^\uFEFF/, '')
    const firstLine = clean.split(/\r?\n/, 1)[0] ?? ''
    const delimiter = detectDelimiter(firstLine)
    const rows: string[][] = []
    let row: string[] = []
    let cell = ''
    let inQuotes = false

    for (let i = 0; i < clean.length; i += 1) {
        const ch = clean[i]
        if (inQuotes) {
            if (ch === '"') {
                if (clean[i + 1] === '"') {
                    cell += '"'
                    i += 1
                } else {
                    inQuotes = false
                }
            } else {
                cell += ch
            }
            continue
        }
        if (ch === '"') {
            inQuotes = true
        } else if (ch === delimiter) {
            row.push(cell.trim())
            cell = ''
        } else if (ch === '\n' || ch === '\r') {
            if (ch === '\r' && clean[i + 1] === '\n') i += 1
            row.push(cell.trim())
            if (row.some((value) => value !== '')) rows.push(row)
            row = []
            cell = ''
        } else {
            cell += ch
        }
    }
    row.push(cell.trim())
    if (row.some((value) => value !== '')) rows.push(row)
    return rows
}

function parseDate(raw: string): string | null {
    const value = raw.trim()
    if (!value) return null
    // ГГГГ-ММ-ДД
    const iso = value.match(/^(\d{4})-(\d{2})-(\d{2})/)
    if (iso) {
        const candidate = `${iso[1]}-${iso[2]}-${iso[3]}`
        const d = new Date(`${candidate}T00:00:00Z`)
        if (!Number.isNaN(d.getTime()) && d.toISOString().startsWith(candidate)) return candidate
    }
    // ДД.ММ.ГГГГ (Кинопоиск)
    const ru = value.match(/^(\d{2})\.(\d{2})\.(\d{4})/)
    if (ru) {
        const candidate = `${ru[3]}-${ru[2]}-${ru[1]}`
        const d = new Date(`${candidate}T00:00:00Z`)
        if (!Number.isNaN(d.getTime()) && d.toISOString().startsWith(candidate)) return candidate
    }
    return null
}

function parseGenres(raw: string, fallback: string): { primary: string; extra: string[] } {
    const mapped: string[] = []
    for (const part of raw.split(/[,/|]/)) {
        const key = part.trim().toLowerCase()
        const id = genreAliases[key]
        if (id && !mapped.includes(id)) mapped.push(id)
    }
    if (mapped.length === 0) return { primary: fallback, extra: [] }
    return { primary: mapped[0], extra: mapped.slice(1, 6) }
}

function parseKind(raw: string): MediaKind {
    const value = raw.trim().toLowerCase()
    if (value.includes('series') || value.includes('сериал') || value.includes('tv') || value.includes('mini')) {
        return 'series'
    }
    return 'movie'
}

function parseStatus(raw: string, hasRatingOrDate: boolean): WatchStatus {
    const value = raw.trim().toLowerCase()
    if (value.includes('буду') || value.includes('план') || value.includes('watchlist') || value.includes('planned')) {
        return 'planned'
    }
    if (value.includes('смотр') && !value.includes('просм')) return 'watching'
    if (value.includes('брош') || value.includes('dropped')) return 'dropped'
    if (value.includes('просм') || value.includes('watched')) return 'watched'
    return hasRatingOrDate ? 'watched' : 'planned'
}

export type CsvImportResult = {
    source: string
    items: MediaDraft[]
}

// Разбирает CSV из Кинопоиска, Letterboxd или IMDb в формат записей «КиноВечера».
export function parseExternalCsv(text: string, fallbackGenre = 'drama'): CsvImportResult {
    const rows = parseCsvRows(text)
    if (rows.length < 2) throw new Error('В CSV-файле нет данных.')

    const headers = rows[0].map((h) => h.trim().toLowerCase())
    const col = (...names: string[]) => {
        for (const name of names) {
            const idx = headers.indexOf(name.toLowerCase())
            if (idx !== -1) return idx
        }
        return -1
    }

    const titleIdx = col('title', 'name', 'название', 'русское название', 'фильм')
    if (titleIdx === -1) {
        throw new Error('Не найден столбец с названием (Title / Name / Название).')
    }

    const origIdx = col('original title', 'оригинальное название', 'original_title')
    const yearIdx = col('year', 'год', 'год выхода', 'release year')
    const ratingIdx = col('your rating', 'rating', 'моя оценка', 'оценка')
    const kindIdx = col('title type', 'type', 'тип')
    const genreIdx = col('genres', 'genre', 'жанры', 'жанр')
    const runtimeIdx = col('runtime (mins)', 'runtime', 'продолжительность', 'длительность')
    const dateIdx = col('watched date', 'date rated', 'date', 'дата просмотра', 'дата оценки')
    const directorIdx = col('directors', 'director', 'режиссёр', 'режиссер')
    const noteIdx = col('review', 'note', 'комментарий', 'заметка', 'tags')
    const statusIdx = col('status', 'статус', 'папка')

    const isLetterboxd = headers.includes('letterboxd uri') || (headers.includes('name') && headers.includes('year'))
    const isImdb = headers.includes('const') || headers.includes('your rating')
    const source = isImdb ? 'IMDb' : isLetterboxd ? 'Letterboxd' : 'Кинопоиск / CSV'

    const currentYear = new Date().getFullYear()
    const items: MediaDraft[] = []

    for (let i = 1; i < rows.length; i += 1) {
        const row = rows[i]
        const get = (idx: number) => (idx >= 0 ? (row[idx] ?? '').trim() : '')

        const rawTitle = get(titleIdx).slice(0, 150)
        const rawOrig = get(origIdx).slice(0, 150)
        const title = rawTitle || rawOrig
        if (!title) continue

        const yearMatch = get(yearIdx).match(/\d{4}/)
        const parsedYear = yearMatch ? Number(yearMatch[0]) : currentYear
        const year = Math.min(Math.max(parsedYear, minYear), maxYear)

        let rating: number | null = null
        const rawRating = get(ratingIdx).replace(',', '.')
        if (rawRating !== '') {
            const num = Number(rawRating)
            if (Number.isFinite(num) && num > 0) {
                // В Letterboxd шкала 0.5–5 звёзд → переводим в 1–10.
                const scaled = isLetterboxd && num <= 5 ? Math.round(num * 2) : Math.round(num)
                if (scaled >= 1 && scaled <= 10) rating = scaled
            }
        }

        const watchedOn = parseDate(get(dateIdx))
        const status = parseStatus(get(statusIdx), rating !== null || watchedOn !== null)
        const kind = parseKind(get(kindIdx))
        const { primary, extra } = parseGenres(get(genreIdx), fallbackGenre)

        const runtimeNum = Number(get(runtimeIdx).replace(/\D/g, ''))
        const runtime = Number.isInteger(runtimeNum) && runtimeNum >= 1 && runtimeNum <= 1000
            ? runtimeNum : null

        items.push({
            title,
            originalTitle: rawOrig,
            description: '',
            kind,
            status,
            year,
            rating: status === 'watched' || status === 'dropped' ? rating : null,
            genre: primary,
            extraGenres: extra,
            favorite: rating !== null && rating >= 9,
            note: get(noteIdx).slice(0, 2000),
            watchedOn: status === 'watched' ? watchedOn : null,
            runtime,
            position: null,
            season: null,
            episode: null,
            seasonEpisodes: null,
            watchUrl: null,
            streamUrl: null,
            sourceId: null,
            tmdbPoster: null,
            tmdbId: null,
            tmdbRating: null,
            director: get(directorIdx).slice(0, 150),
            cast: '',
            rewatchCount: 0,
        })
    }

    if (items.length === 0) throw new Error('Не удалось прочитать ни одной записи из CSV.')
    return { source, items }
}
