import { getPlayer, readPlayerMessage } from './player'
import { describe, expect, it } from 'vitest'
import { buildBackup, missingMediaIds, parseCollections } from './backup'
import { decodeCsv, parseExternalCsv } from './csvImport'
import { calculateLocalStats, createDemoItems, demoGenres } from './demoData'
import { episodesPatch, getWatched, withEpisodes, withProgress } from './episodes'
import { extractKinopoiskId, kinopoiskUrl } from './kinopoisk'
import { pickReleases, releaseWhen } from './releases'
import { checkFilters, defaultFilters, formatVotes } from './tonight'
import { formatMinutes, getProgress, plural } from './text'
import { elapsedMinutes, estimateWatchedMinute } from './watchSession'
import { isShareableUrl } from './sharedHosts'
import { watchServices } from './watchService'
import { isSafeUrl, normalizeUrl } from './watchUrl'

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

describe('kinopoisk', () => {
    it('opens the exact page and falls back to search', () => {
        const film = { kind: 'movie' as const, title: 'Дюна', year: 2021, sourceId: '409424' }
        expect(kinopoiskUrl(film)).toBe('https://www.kinopoisk.ru/film/409424/')
        expect(kinopoiskUrl({ ...film, kind: 'series' })).toBe('https://www.kinopoisk.ru/series/409424/')
        expect(decodeURIComponent(kinopoiskUrl({ ...film, sourceId: null }))).toContain('kp_query=Дюна+2021')
        expect(extractKinopoiskId('https://www.kinopoisk.ru/series/404900/?from=x')).toBe('404900')
        expect(extractKinopoiskId('https://example.com/film/1')).toBeNull()
    })
})

describe('watch link', () => {
    it('opens only plain https pages', () => {
        expect(isSafeUrl('https://www.ivi.ru/watch/1')).toBe(true)
        for (const bad of [null, '', 'javascript:alert(1)', 'data:text/html,x', 'http://ivi.ru/1', 'https://user@ivi.ru/1', 'x']) {
            expect(isSafeUrl(bad)).toBe(false)
        }
    })

    it('shares only official services', () => {
        for (const good of ['https://www.ivi.ru/watch/1', 'https://hd.kinopoisk.ru/film/1', 'https://youtu.be/abc']) {
            expect(isShareableUrl(good)).toBe(true)
        }
        for (const bad of ['https://ivi.ru.evil.com/1', 'https://evil.com/ivi.ru/', 'https://notivi.ru/1', 'https://ivi.ru@evil.com/', 'https://ivi.ru:8443/', null]) {
            expect(isShareableUrl(bad)).toBe(false)
        }
    })

    it('searches the chosen service by title', () => {
        const film = { kind: 'movie' as const, sourceId: '409424', title: 'Дюна & Ко', year: 2021 }
        const url = (id: string) => new URL(watchServices.find((service) => service.id === id)!.url(film))
        expect(url('rutube').searchParams.get('query')).toBe('Дюна & Ко 2021')
        expect(url('ivi').searchParams.get('ivi_search')).toBe('Дюна & Ко')
        expect(url('kinopoisk').href).toBe('https://www.kinopoisk.ru/film/409424/')
        for (const { url: make } of watchServices) expect(isSafeUrl(make(film))).toBe(true)
        expect(new URL(watchServices[0].url({ ...film, kind: 'series' })).searchParams.get('query')).toBe('Дюна & Ко сериал')
    })

    it('cleans pasted text', () => {
        expect(normalizeUrl('  http://ok.ru/video/1 ')).toBe('https://ok.ru/video/1')
        expect(normalizeUrl('')).toBeNull()
        expect(normalizeUrl('javascript:alert(1)')).toBeUndefined()
    })
})

describe('episodes', () => {
    const base = {
        ...createDemoItems().find((i) => i.kind === 'series' && i.status === 'watching')!,
        season: 2, episode: 3, seasonEpisodes: 10, episodes: {},
    }

    it('reads old records without ticks', () => {
        expect(getWatched(base)).toEqual({ 2: [1, 2, 3] })
        expect(getWatched({ ...base, episodes: { 1: [5] } })).toEqual({ 1: [5] })
    })

    it('moves the current episode after the ticks', () => {
        expect(episodesPatch({ ...base, status: 'planned' }, { 1: [1, 2], 3: [1, 4] }, { 3: 8 }))
            .toEqual({ episodes: { 1: [1, 2], 3: [1, 4] }, season: 3, episode: 4, seasonEpisodes: 8, status: 'watching' })
        expect(episodesPatch(base, {}, {})).toEqual({ episodes: {}, season: 1, episode: 0, seasonEpisodes: null })
    })

    it('moves the ticks after the current episode', () => {
        expect(withEpisodes(base, { episode: 4 }).episodes).toEqual({ 2: [1, 2, 3, 4] })
        expect(withEpisodes(base, { episode: 1 }).episodes).toEqual({ 2: [1] })
        expect(withEpisodes(base, { season: 3, episode: 0 }).episodes).toEqual({ 2: [1, 2, 3] })
        expect(withEpisodes({ ...base, episodes: { 2: [3] } }, { episode: 4 }).episodes).toEqual({ 2: [3, 4] })
        expect(withEpisodes(base, { rating: 5 }).episodes).toBeUndefined()
        expect(withEpisodes({ ...base, episodes: { 2: [2] } }, { episode: 3 })).toEqual({ episode: 3 })
    })
})

describe('плеер на сайте', () => {
    const rutube = `https://rutube.ru/video/${'a'.repeat(32)}/`
    const idle = { time: 0, duration: 0, paused: false, ended: false }

    it('собирает адрес только для трёх сервисов и с нужной секунды', () => {
        expect(getPlayer(rutube, 600)?.src).toContain('t=600')
        expect(getPlayer('https://youtu.be/aqz-KE-bpKQ', 60)?.src).toContain('start=60')
        expect(getPlayer('https://vkvideo.ru/video-1_2', 90)?.src).toContain('t=90s')
        for (const link of ['https://www.ivi.ru/watch/1', 'https://rutube.ru.evil.com/video/' + 'a'.repeat(32), 'http://rutube.ru/', 'javascript:alert(1)', null]) {
            expect(getPlayer(link)).toBeNull()
        }
    })

    it('понимает сообщения каждого плеера', () => {
        expect(readPlayerMessage('{"event":"infoDelivery","info":{"currentTime":70,"duration":635,"playerState":2}}', idle))
            .toEqual({ time: 70, duration: 635, paused: true, ended: false })
        expect(readPlayerMessage('{"type":"player:currentTime","data":{"time":36.8,"duration":364}}', idle)?.time).toBe(36.8)
        expect(readPlayerMessage({ event: 'timeupdate', state: 'playing', time: 77, duration: 5500 }, idle)?.time).toBe(77)
        expect(readPlayerMessage({ event: 'inited', state: 'unstarted', time: 0 }, idle)).toBeNull()
        expect(readPlayerMessage('мусор', idle)).toBeNull()
    })

    it('новая серия начинается с нуля', () => {
        const item = { kind: 'series' as const, status: 'watching' as const, season: 1, episode: 2, seasonEpisodes: 8, episodes: {}, watchUrl: rutube }
        expect(withProgress(item, { season: 1, episode: 3 }).position).toBeNull()
        expect('position' in withProgress(item, { favorite: true })).toBe(false)
    })
})

describe('tonight filters', () => {
    it('formats the number of votes', () => {
        expect(formatVotes(412_300)).toBe('412 тыс. оценок')
        expect(formatVotes(1_234_567)).toBe('1,2 млн оценок')
    })

    it('keeps valid saved filters and resets unknown ones', () => {
        expect(checkFilters(null, ['comedy'])).toEqual(defaultFilters)
        const saved = { ...defaultFilters, genre: 'comedy', country: 'korea', rating: 8 }
        expect(checkFilters(saved, ['comedy'])).toEqual(saved)
        expect(checkFilters({ ...saved, genre: 'старый', fame: 'x', time: '45' }, ['comedy']))
            .toEqual({ ...saved, genre: '' })
    })
})
