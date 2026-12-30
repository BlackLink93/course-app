import { countWatched } from './episodes'
import type { Genre } from '../types/genre'
import type { Collection, MediaItem } from '../types/media'
import type { MediaStats, StatsKind } from '../services/stats'

export const demoGenres: Genre[] = [
    { id: 'action', name: 'Боевик' },
    { id: 'adventure', name: 'Приключения' },
    { id: 'animation', name: 'Анимация' },
    { id: 'comedy', name: 'Комедия' },
    { id: 'crime', name: 'Криминал' },
    { id: 'detective', name: 'Детектив' },
    { id: 'documentary', name: 'Документальный' },
    { id: 'drama', name: 'Драма' },
    { id: 'family', name: 'Семейный' },
    { id: 'fantasy', name: 'Фэнтези' },
    { id: 'history', name: 'Исторический' },
    { id: 'horror', name: 'Ужасы' },
    { id: 'romance', name: 'Мелодрама' },
    { id: 'sci-fi', name: 'Фантастика' },
    { id: 'thriller', name: 'Триллер' },
    { id: 'war', name: 'Военный' },
]

function monthAgo(monthsBack: number, day = 14): string {
    const now = new Date()
    const d = new Date(now.getFullYear(), now.getMonth() - monthsBack, Math.min(day, 28))
    const mm = String(d.getMonth() + 1).padStart(2, '0')
    const dd = String(d.getDate()).padStart(2, '0')
    return `${d.getFullYear()}-${mm}-${dd}`
}

export function createDemoItems(): MediaItem[] {
    const now = new Date().toISOString()
    return [
        {
            id: 'demo-1',
            title: 'Интерстеллар',
            originalTitle: 'Interstellar',
            description: 'Команда исследователей отправляется через червоточину в поисках нового дома для человечества.',
            kind: 'movie',
            status: 'watched',
            year: 2014,
            rating: 10,
            genre: 'sci-fi',
            genreName: 'Фантастика',
            extraGenres: ['drama', 'adventure'],
            favorite: true,
            note: 'Музыка Ханса Циммера и финал пробирают каждый раз. Обязательно пересмотреть в хорошем звуке.',
            watchedOn: monthAgo(1, 18),
            runtime: 169,
            position: null,
            season: null,
            episode: null,
            seasonEpisodes: null,
            watchUrl: null,
            sourceId: '258687',
            episodes: {},
            posterPath: null,
            tmdbPoster: null,
            tmdbId: 157336,
            tmdbRating: 8.4,
            director: 'Кристофер Нолан',
            cast: 'Мэттью Макконахи, Энн Хэтэуэй, Джессика Честейн',
            rewatchCount: 2,
            createdAt: '2026-11-10T18:00:00Z',
            updatedAt: now,
        },
        {
            id: 'demo-2',
            title: 'Дюна: Часть вторая',
            originalTitle: 'Dune: Part Two',
            description: 'Пол Атрейдес объединяется с фрименами на Арракисе, чтобы остановить дом Харконненов.',
            kind: 'movie',
            status: 'planned',
            year: 2024,
            rating: null,
            genre: 'sci-fi',
            genreName: 'Фантастика',
            extraGenres: ['adventure', 'drama'],
            favorite: false,
            note: 'Оставить на свободный вечер — идёт почти три часа.',
            watchedOn: null,
            runtime: 166,
            position: null,
            season: null,
            episode: null,
            seasonEpisodes: null,
            watchUrl: null,
            sourceId: '4540126',
            episodes: {},
            posterPath: null,
            tmdbPoster: null,
            tmdbId: 693134,
            tmdbRating: 8.2,
            director: 'Дени Вильнёв',
            cast: 'Тимоти Шаламе, Зендея, Ребекка Фергюсон',
            rewatchCount: 0,
            createdAt: '2026-12-20T19:30:00Z',
            updatedAt: now,
        },
        {
            id: 'demo-3',
            title: 'Разделение',
            originalTitle: 'Severance',
            description: 'Сотрудники корпорации Lumon проходят процедуру разделения рабочих и личных воспоминаний.',
            kind: 'series',
            status: 'watching',
            year: 2022,
            rating: null,
            genre: 'thriller',
            genreName: 'Триллер',
            extraGenres: ['sci-fi', 'detective'],
            favorite: true,
            note: 'Невероятная атмосфера офисной антиутопии, интрига держит в каждой серии.',
            watchedOn: null,
            runtime: 50,
            position: null,
            season: 2,
            episode: 4,
            seasonEpisodes: 10,
            watchUrl: null,
            sourceId: '1343318',
            episodes: {},
            posterPath: null,
            tmdbPoster: null,
            tmdbId: 95396,
            tmdbRating: 8.4,
            director: 'Дэн Эриксон',
            cast: 'Адам Скотт, Бритт Лоуэр, Зак Черри, Джон Туртурро',
            rewatchCount: 0,
            createdAt: '2026-12-18T21:00:00Z',
            updatedAt: now,
        },
        {
            id: 'demo-4',
            title: 'Отель «Гранд Будапешт»',
            originalTitle: 'The Grand Budapest Hotel',
            description: 'Приключения легендарного консьержа Густава и его юного друга портье Зеро в межвоенной Европе.',
            kind: 'movie',
            status: 'watching',
            year: 2014,
            rating: null,
            genre: 'comedy',
            genreName: 'Комедия',
            extraGenres: ['adventure', 'drama'],
            favorite: false,
            note: 'Поставили на паузу после побега из тюрьмы — досмотреть завтра.',
            watchedOn: null,
            runtime: 100,
            position: 55,
            season: null,
            episode: null,
            seasonEpisodes: null,
            watchUrl: null,
            sourceId: '683999',
            episodes: {},
            posterPath: null,
            tmdbPoster: null,
            tmdbId: 120467,
            tmdbRating: 8.1,
            director: 'Уэс Андерсон',
            cast: 'Рэйф Файнс, Тони Револори, Сирша Ронан',
            rewatchCount: 0,
            createdAt: '2026-12-16T20:10:00Z',
            updatedAt: now,
        },
        {
            id: 'demo-5',
            title: 'Унесённые призраками',
            originalTitle: '千と千尋の神隠し',
            description: 'Маленькая Тихиро попадает в загадочный мир духов и пытается спасти своих родителей.',
            kind: 'movie',
            status: 'watched',
            year: 2001,
            rating: 10,
            genre: 'animation',
            genreName: 'Анимация',
            extraGenres: ['fantasy', 'family'],
            favorite: true,
            note: 'Тёплая сказка, к которой хочется возвращаться зимой.',
            watchedOn: monthAgo(2, 9),
            runtime: 125,
            position: null,
            season: null,
            episode: null,
            seasonEpisodes: null,
            watchUrl: null,
            sourceId: '370',
            episodes: {},
            posterPath: null,
            tmdbPoster: null,
            tmdbId: 129,
            tmdbRating: 8.5,
            director: 'Хаяо Миядзаки',
            cast: 'Руми Хиираги, Мию Ирино',
            rewatchCount: 3,
            createdAt: '2026-10-12T17:00:00Z',
            updatedAt: now,
        },
        {
            id: 'demo-6',
            title: 'Достать ножи',
            originalTitle: 'Knives Out',
            description: 'После смерти известного автора детективов эксцентричный сыщик Бенуа Блан расследует дело в особняке его семьи.',
            kind: 'movie',
            status: 'planned',
            year: 2019,
            rating: null,
            genre: 'detective',
            genreName: 'Детектив',
            extraGenres: ['comedy', 'crime'],
            favorite: false,
            note: 'Посоветовали для уютного вечера в компании.',
            watchedOn: null,
            runtime: 130,
            position: null,
            season: null,
            episode: null,
            seasonEpisodes: null,
            watchUrl: null,
            sourceId: '1188529',
            episodes: {},
            posterPath: null,
            tmdbPoster: null,
            tmdbId: 546554,
            tmdbRating: 7.8,
            director: 'Райан Джонсон',
            cast: 'Дэниэл Крейг, Ана де Армас, Крис Эванс',
            rewatchCount: 0,
            createdAt: '2026-12-22T15:00:00Z',
            updatedAt: now,
        },
        {
            id: 'demo-7',
            title: 'Во все тяжкие',
            originalTitle: 'Breaking Bad',
            description: 'Школьный учитель химии решается на рискованный путь ради обеспечения семьи.',
            kind: 'series',
            status: 'watched',
            year: 2008,
            rating: 10,
            genre: 'crime',
            genreName: 'Криминал',
            extraGenres: ['drama', 'thriller'],
            favorite: true,
            note: 'Эталонная драматургия, ни одного проходного сезона.',
            watchedOn: monthAgo(4, 21),
            runtime: 47,
            position: null,
            season: 5,
            episode: 16,
            seasonEpisodes: 16,
            watchUrl: null,
            sourceId: '404900',
            episodes: {},
            posterPath: null,
            tmdbPoster: null,
            tmdbId: 1396,
            tmdbRating: 8.9,
            director: 'Винс Гиллиган',
            cast: 'Брайан Крэнстон, Аарон Пол, Анна Ганн',
            rewatchCount: 1,
            createdAt: '2026-08-19T12:00:00Z',
            updatedAt: now,
        },
        {
            id: 'demo-8',
            title: 'Одержимость',
            originalTitle: 'Whiplash',
            description: 'Молодой барабанщик сталкивается с беспощадным дирижёром элитной консерватории.',
            kind: 'movie',
            status: 'watched',
            year: 2014,
            rating: 9,
            genre: 'drama',
            genreName: 'Драма',
            extraGenres: ['thriller'],
            favorite: false,
            note: 'Напряжение как в триллере, финальное соло — восторг.',
            watchedOn: monthAgo(0, 5),
            runtime: 107,
            position: null,
            season: null,
            episode: null,
            seasonEpisodes: null,
            watchUrl: null,
            sourceId: '725190',
            episodes: {},
            posterPath: null,
            tmdbPoster: null,
            tmdbId: 244786,
            tmdbRating: 8.4,
            director: 'Дэмьен Шазелл',
            cast: 'Майлз Теллер, Дж.К. Симмонс',
            rewatchCount: 0,
            createdAt: '2026-12-05T20:00:00Z',
            updatedAt: now,
        },
        {
            id: 'demo-9',
            title: 'Клаус',
            originalTitle: 'Klaus',
            description: 'Ленивого почтальона отправляют в далёкий северный городок, где он знакомится с загадочным мастером игрушек.',
            kind: 'movie',
            status: 'planned',
            year: 2019,
            rating: null,
            genre: 'animation',
            genreName: 'Анимация',
            extraGenres: ['family', 'comedy'],
            favorite: false,
            note: 'Идеально на новогодние выходные.',
            watchedOn: null,
            runtime: 96,
            position: null,
            season: null,
            episode: null,
            seasonEpisodes: null,
            watchUrl: null,
            sourceId: '957887',
            episodes: {},
            posterPath: null,
            tmdbPoster: null,
            tmdbId: 508965,
            tmdbRating: 8.2,
            director: 'Серхио Паблос',
            cast: 'Джейсон Шварцман, Дж.К. Симмонс',
            rewatchCount: 0,
            createdAt: '2026-12-24T11:00:00Z',
            updatedAt: now,
        },
        {
            id: 'demo-10',
            title: 'Паразиты',
            originalTitle: '기생충',
            description: 'Бедная семья постепенно устраивается работать в роскошный дом богатых владельцев.',
            kind: 'movie',
            status: 'watched',
            year: 2019,
            rating: 9,
            genre: 'thriller',
            genreName: 'Триллер',
            extraGenres: ['drama', 'comedy'],
            favorite: true,
            note: 'Резкая смена тональности в середине фильма — блестяще.',
            watchedOn: monthAgo(3, 12),
            runtime: 132,
            position: null,
            season: null,
            episode: null,
            seasonEpisodes: null,
            watchUrl: null,
            sourceId: '1043758',
            episodes: {},
            posterPath: null,
            tmdbPoster: null,
            tmdbId: 496243,
            tmdbRating: 8.5,
            director: 'Пон Чжун Хо',
            cast: 'Сон Кан Хо, Ли Сон Гюн, Чо Ё Джон',
            rewatchCount: 0,
            createdAt: '2026-09-12T18:00:00Z',
            updatedAt: now,
        },
        {
            id: 'demo-11',
            title: 'Кольца власти',
            originalTitle: 'The Lord of the Rings: The Rings of Power',
            description: 'История Второй эпохи Средиземья и создания Колец власти.',
            kind: 'series',
            status: 'dropped',
            year: 2022,
            rating: 5,
            genre: 'fantasy',
            genreName: 'Фэнтези',
            extraGenres: ['adventure'],
            favorite: false,
            note: 'Картинка красивая, но сюжет затянут — остановился на 4-й серии.',
            watchedOn: null,
            runtime: 65,
            position: null,
            season: 1,
            episode: 4,
            seasonEpisodes: 8,
            watchUrl: null,
            sourceId: '1112513',
            episodes: {},
            posterPath: null,
            tmdbPoster: null,
            tmdbId: 84773,
            tmdbRating: 7.3,
            director: 'Дж.Д. Пэйн, Патрик Маккей',
            cast: 'Морфидд Кларк, Роберт Арамайо',
            rewatchCount: 0,
            createdAt: '2026-11-02T14:00:00Z',
            updatedAt: now,
        },
        {
            id: 'demo-12',
            title: 'Ла-Ла Ленд',
            originalTitle: 'La La Land',
            description: 'История любви джазового пианиста и начинающей актрисы в Лос-Анджелесе.',
            kind: 'movie',
            status: 'planned',
            year: 2016,
            rating: null,
            genre: 'romance',
            genreName: 'Мелодрама',
            extraGenres: ['drama', 'comedy'],
            favorite: false,
            note: '',
            watchedOn: null,
            runtime: 128,
            position: null,
            season: null,
            episode: null,
            seasonEpisodes: null,
            watchUrl: null,
            sourceId: '841081',
            episodes: {},
            posterPath: null,
            tmdbPoster: null,
            tmdbId: 313369,
            tmdbRating: 7.9,
            director: 'Дэмьен Шазелл',
            cast: 'Райан Гослинг, Эмма Стоун',
            rewatchCount: 0,
            createdAt: '2026-12-26T16:00:00Z',
            updatedAt: now,
        },
    ]
}

export function createDemoCollections(): Collection[] {
    const now = new Date().toISOString()
    return [
        {
            id: 'demo-col-1',
            name: 'На вечер с друзьями',
            description: 'Лёгкие, динамичные и остроумные фильмы для компании',
            mediaIds: ['demo-4', 'demo-6', 'demo-9', 'demo-10'],
            shareToken: null,
            shareNotes: false,
            createdAt: now,
        },
        {
            id: 'demo-col-2',
            name: 'Научная фантастика',
            description: 'Космос, антиутопии и масштабные миры',
            mediaIds: ['demo-1', 'demo-2', 'demo-3'],
            shareToken: null,
            shareNotes: false,
            createdAt: now,
        },
        {
            id: 'demo-col-3',
            name: 'Золотой фонд',
            description: 'То, что точно стоит пересмотреть',
            mediaIds: ['demo-1', 'demo-5', 'demo-7'],
            shareToken: null,
            shareNotes: false,
            createdAt: now,
        },
    ]
}

function avg(values: number[]): number | null {
    if (values.length === 0) return null
    return Math.round((values.reduce((sum, v) => sum + v, 0) / values.length) * 10) / 10
}

// Локальный расчёт статистики для демо-режима (повторяет формулу backend/src/summary.ts).
export function calculateLocalStats(
    items: MediaItem[],
    genresList: Genre[],
    kind: StatsKind,
    year: number | null = null,
): MediaStats {
    const byKind = kind === 'all' ? items : items.filter((item) => item.kind === kind)
    const yearSet = new Set<number>()
    for (const item of byKind) {
        if (item.status === 'watched' && item.watchedOn && /^\d{4}-/.test(item.watchedOn)) {
            yearSet.add(Number(item.watchedOn.slice(0, 4)))
        }
    }
    const years = [...yearSet].sort((a, b) => b - a)

    const filtered = year === null
        ? byKind
        : byKind.filter((item) => item.status === 'watched' && item.watchedOn?.startsWith(`${year}-`))
    const watched = filtered.filter((item) => item.status === 'watched')
    const rated = watched.filter((item): item is MediaItem & { rating: number } => item.rating !== null)

    const ratings = Array<number>(10).fill(0)
    for (const item of rated) ratings[item.rating - 1] += 1

    const months: Record<string, number> = {}
    const days: Record<string, number> = {}
    let watchedWithoutDate = 0
    for (const item of watched) {
        if (!item.watchedOn) {
            watchedWithoutDate += 1
            continue
        }
        const month = item.watchedOn.slice(0, 7)
        const day = item.watchedOn.slice(0, 10)
        months[month] = (months[month] ?? 0) + 1
        days[day] = (days[day] ?? 0) + 1
    }

    const genreNames = new Map(genresList.map((g) => [g.id, g.name]))
    const genresMap = new Map<string, { id: string; name: string; watched: number; ratings: number[] }>()
    for (const item of watched) {
        const ids = [...new Set([item.genre, ...item.extraGenres])]
        for (const id of ids) {
            const name = genreNames.get(id) ?? item.genreName
            const bucket = genresMap.get(id) ?? { id, name, watched: 0, ratings: [] }
            bucket.watched += 1
            if (item.rating !== null) bucket.ratings.push(item.rating)
            genresMap.set(id, bucket)
        }
    }

    const movieMinutes = watched
        .filter((item) => item.kind === 'movie')
        .reduce((sum, item) => sum + (item.runtime ?? 0), 0)

    let seriesEpisodes = 0
    let seriesMinutes = 0
    for (const item of filtered) {
        if (item.kind !== 'series') continue
        if (item.status !== 'watched' && item.status !== 'watching') continue
        const last = item.status === 'watched'
            ? (item.episode ?? item.seasonEpisodes ?? 0)
            : (item.episode ?? 0)
        const episodes = Math.max(last, countWatched(item.episodes))
        if (episodes > 0) {
            seriesEpisodes += episodes
            if (item.runtime) seriesMinutes += episodes * item.runtime
        }
    }

    const compared = rated
        .filter((item) => item.tmdbRating !== null && item.tmdbRating > 0)
        .map((item) => ({
            id: item.id,
            title: item.title,
            rating: item.rating,
            tmdbRating: item.tmdbRating!,
            diff: Math.round((item.rating - item.tmdbRating!) * 10) / 10,
        }))

    return {
        total: filtered.length,
        watched: watched.length,
        watching: filtered.filter((item) => item.status === 'watching').length,
        planned: filtered.filter((item) => item.status === 'planned').length,
        dropped: filtered.filter((item) => item.status === 'dropped').length,
        favorites: filtered.filter((item) => item.favorite).length,
        rewatches: filtered.reduce((sum, item) => sum + item.rewatchCount, 0),
        watchedWithoutDate,
        averageRating: avg(rated.map((item) => item.rating)),
        movieMinutes,
        seriesEpisodes,
        seriesMinutes,
        totalMinutes: movieMinutes + seriesMinutes,
        ratings,
        genres: [...genresMap.values()]
            .map((g) => ({ id: g.id, name: g.name, watched: g.watched, averageRating: avg(g.ratings) }))
            .sort((a, b) => b.watched - a.watched || a.name.localeCompare(b.name, 'ru')),
        months,
        days,
        years,
        best: [...rated]
            .sort((a, b) => b.rating - a.rating || a.title.localeCompare(b.title, 'ru'))
            .slice(0, 5)
            .map(({ id, title, rating }) => ({ id, title, rating })),
        vsTmdb: {
            count: compared.length,
            avgDiff: avg(compared.map((c) => c.diff)),
            higher: [...compared].filter((c) => c.diff > 0)
                .sort((a, b) => b.diff - a.diff || a.title.localeCompare(b.title, 'ru'))
                .slice(0, 3),
            lower: [...compared].filter((c) => c.diff < 0)
                .sort((a, b) => a.diff - b.diff || a.title.localeCompare(b.title, 'ru'))
                .slice(0, 3),
        },
    }
}
