import { describe, expect, it } from 'vitest'
import { buildBackup, missingMediaIds, parseCollections } from './backup'
import { decodeCsv, parseExternalCsv } from './csvImport'
import { calculateLocalStats, createDemoItems, demoGenres } from './demoData'
import { pickReleases, releaseWhen } from './releases'
import { formatMinutes, getProgress, plural } from './text'
import { elapsedMinutes, estimateWatchedMinute, kinopoiskSearchUrl } from './watchSession'

describe('text helpers', () => {
    it('declines Russian plurals properly', () => {
        expect(plural(1, 'фильм', 'фильма', 'фильмов')).toBe('1 фильм')
        expect(plural(2, 'фильм', 'фильма', 'фильмов')).toBe('2 фильма')
        expect(plural(5, 'фильм', 'фильма', 'фильмов')).toBe('5 фильмов')
        expect(plural(11, 'фильм', 'фильма', 'фильмов')).toBe('11 фильмов')
        expect(plural(21, 'фильм', 'фильма', 'фильмов')).toBe('21 фильм')
    })

    it('formats minutes to hours and minutes', () => {
        expect(formatMinutes(45)).toBe('45 мин')
        expect(formatMinutes(120)).toBe('2 ч')
        expect(formatMinutes(155)).toBe('2 ч 35 мин')
    })

    it('calculates progress for movies and series', () => {
        const items = createDemoItems()
        const series = items.find((i) => i.kind === 'series' && i.status === 'watching')!
        expect(getProgress(series).text).toContain('2 сезон, 4 серия из 10')
        expect(getProgress(series).share).toBeCloseTo(0.4)

        const movie = items.find((i) => i.kind === 'movie' && i.status === 'watching')!
        expect(getProgress(movie).text).toBe('осталось 45 мин')
        expect(getProgress(movie).share).toBeCloseTo(0.55)
    })
})

describe('decodeCsv', () => {
    it('reads both UTF-8 and windows-1251 files', () => {
        expect(decodeCsv(new TextEncoder().encode('Брат').buffer)).toBe('Брат')
        expect(decodeCsv(new Uint8Array([0xc1, 0xf0, 0xe0, 0xf2]).buffer)).toBe('Брат')
    })
})

describe('parseExternalCsv', () => {
    it('parses Letterboxd CSV and converts 5-star ratings to 10-point scale', () => {
        const csv = [
            'Date,Name,Year,Letterboxd URI,Rating',
            '2026-03-10,Interstellar,2014,https://boxd.it/1,4.5',
            '2026-03-12,"Dune, Part Two",2024,https://boxd.it/2,5',
        ].join('\n')
        const result = parseExternalCsv(csv)
        expect(result.source).toBe('Letterboxd')
        expect(result.items).toHaveLength(2)
        expect(result.items[0].title).toBe('Interstellar')
        expect(result.items[0].rating).toBe(9)
        expect(result.items[0].watchedOn).toBe('2026-03-10')
        expect(result.items[1].title).toBe('Dune, Part Two')
        expect(result.items[1].rating).toBe(10)
    })

    it('parses Kinopoisk semicolon CSV with Russian headers and dates', () => {
        const csv = [
            'Название;Оригинальное название;Год;Моя оценка;Жанры;Дата оценки;Тип',
            'Начало;Inception;2010;9;Фантастика, Триллер;15.05.2026;Фильм',
            'Во все тяжкие;Breaking Bad;2008;10;Криминал, Драма;20.06.2026;Сериал',
        ].join('\n')
        const result = parseExternalCsv(csv)
        expect(result.items).toHaveLength(2)
        expect(result.items[0].genre).toBe('sci-fi')
        expect(result.items[0].extraGenres).toEqual(['thriller'])
        expect(result.items[0].watchedOn).toBe('2026-05-15')
        expect(result.items[1].kind).toBe('series')
    })

    it('rejects CSV without a title column', () => {
        expect(() => parseExternalCsv('Foo,Bar\n1,2')).toThrow(/названием/i)
    })
})

describe('calculateLocalStats', () => {
    it('computes series stats, vsTmdb comparison, days heatmap, and year filter', () => {
        const items = createDemoItems()
        const all = calculateLocalStats(items, demoGenres, 'all')
        expect(all.watched).toBeGreaterThan(0)
        expect(all.seriesEpisodes).toBeGreaterThan(0)
        expect(all.vsTmdb.count).toBeGreaterThan(0)
        expect(Object.keys(all.days).length).toBeGreaterThan(0)
        expect(all.years.length).toBeGreaterThan(0)

        const seriesOnly = calculateLocalStats(items, demoGenres, 'series')
        expect(seriesOnly.seriesMinutes).toBeGreaterThan(0)
    })
})

describe('watchSession', () => {
    it('builds an official Kinopoisk search URL', () => {
        const url = kinopoiskSearchUrl('Интерстеллар', 2014)
        expect(url.startsWith('https://www.kinopoisk.ru/index.php?')).toBe(true)
        expect(decodeURIComponent(url)).toContain('Интерстеллар')
        expect(url).toContain('2014')
    })

    it('estimates watched minute clamped to runtime', () => {
        const startedAt = 1_000_000
        const session = { mediaId: 'm1', title: 'Фильм', startedAt, initialPosition: 30 }
        expect(elapsedMinutes(session, startedAt + 45 * 60_000)).toBe(45)
        expect(estimateWatchedMinute(session, 120, startedAt + 45 * 60_000)).toBe(75)
        expect(estimateWatchedMinute(session, 120, startedAt + 150 * 60_000)).toBe(120)
    })
})

describe('backup', () => {
    it('restores collections by title, year and kind', () => {
        const items = createDemoItems()
        const file = JSON.parse(JSON.stringify(buildBackup(items, [{
            id: 'c', name: 'Вечер', description: '', mediaIds: [items[0].id, items[1].id, 'нет такой'],
            shareToken: 'секрет', shareNotes: true, createdAt: '',
        }])))
        expect(JSON.stringify(file)).not.toContain('секрет')
        const [saved] = parseCollections(file.collections)
        const restored = items.map((item) => ({ ...item, id: `new-${item.id}` }))
        expect(missingMediaIds(saved, restored, [`new-${items[0].id}`])).toEqual([`new-${items[1].id}`])
        expect(parseCollections(undefined)).toEqual([])
        expect(parseCollections([null, { name: ' ' }, { name: 'А', items: [{ title: 1 }, null] }]))
            .toEqual([{ name: 'А', description: '', items: [] }])
    })
})

describe('releases', () => {
    const series = {
        ...createDemoItems().find((i) => i.kind === 'series' && i.status === 'watching')!, season: 2, episode: 4,
    }
    const release = (last: string, episode: number, next: string | null = null) => [{
        id: series.id, last: { date: last, season: 2, episode },
        next: next ? { date: next, season: 2, episode: episode + 1 } : null,
    }]

    it('shows only fresh and near episodes the person has not seen', () => {
        const day = '2026-12-29'
        expect(pickReleases([series], release('2026-12-27', 5, '2027-01-03'), day, []).map((c) => c.days)).toEqual([-2, 5])
        expect(pickReleases([series], release('2026-12-27', 4), day, [])).toEqual([])
        expect(pickReleases([series], release('2026-11-01', 5), day, [])).toEqual([])
        expect(pickReleases([series], release('2026-12-27', 5), day, [`${series.id}:2:5`])).toEqual([])
        expect(pickReleases([{ ...series, status: 'dropped' }], release('2026-12-27', 5), day, [])).toEqual([])
    })

    it('says when the episode is out', () => {
        expect(releaseWhen(0, '2026-12-29')).toBe('Сегодня')
        expect(releaseWhen(5, '2027-01-03')).toBe('Выйдет 3 января')
        expect(releaseWhen(-2, '2026-12-27')).toBe('Вышла 27 декабря')
    })
})
