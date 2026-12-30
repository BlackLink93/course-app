import test from 'node:test'
import assert from 'node:assert/strict'
import { calculateMediaSummary } from './summary.js'
import type { SummaryMedia } from './summary.js'
import { HttpError, mediaKey, parseCreateMedia, parseImport } from './validation.js'

function media(part: Partial<SummaryMedia>): SummaryMedia {
    return {
        id: '1', title: 'Фильм', kind: 'movie', status: 'watched', rating: null,
        favorite: false, runtime_min: null, watched_on: null,
        genres: { id: 'drama', name: 'Драма' }, ...part,
    }
}

test('пустой список', () => {
    const result = calculateMediaSummary([])
    assert.equal(result.total, 0)
    assert.equal(result.dropped, 0)
    assert.equal(result.rewatches, 0)
    assert.equal(result.seriesEpisodes, 0)
    assert.equal(result.seriesMinutes, 0)
    assert.equal(result.totalMinutes, 0)
    assert.equal(result.watchedWithoutDate, 0)
    assert.equal(result.averageRating, null)
    assert.deepEqual(result.ratings, Array(10).fill(0))
    assert.deepEqual(result.best, [])
})

test('средняя только по просмотренным с оценкой, с округлением', () => {
    const result = calculateMediaSummary([
        media({ rating: 8 }), media({ rating: 7 }), media({ rating: 7 }),
        media({ rating: null }), media({ status: 'planned', rating: 1 }),
        media({ status: 'dropped', rating: 2 }),
    ])
    assert.equal(result.total, 6)
    assert.equal(result.watched, 4)
    assert.equal(result.dropped, 1)
    assert.equal(result.watchedWithoutDate, 4)
    assert.equal(result.averageRating, 7.3)
    assert.equal(result.ratings[6], 2)
    assert.equal(result.ratings[0], 0)
})

test('жанры (включая дополнительные), месяцы, минуты фильмов и сериалов, пересмотры и лучшие', () => {
    const scifi = { id: 'sci-fi', name: 'Фантастика' }
    const thriller = { id: 'thriller', name: 'Триллер' }
    const result = calculateMediaSummary([
        media({
            id: 'a', title: 'А', rating: 9, runtime_min: 120, watched_on: '2026-12-01',
            rewatch_count: 2, media_entry_genres: [{ genres: thriller }],
        }),
        media({ id: 'b', title: 'Б', rating: 10, runtime_min: 90, watched_on: '2026-12-31', genres: scifi }),
        media({
            id: 'c', title: 'В', kind: 'series', runtime_min: 50, episode: 10,
            watched_on: '2026-11-05', genres: scifi,
        }),
        media({ id: 'd', status: 'watching', kind: 'series', episode: 3, runtime_min: 40 }),
    ])
    assert.equal(result.movieMinutes, 210)
    assert.equal(result.seriesEpisodes, 13)
    assert.equal(result.seriesMinutes, 620)
    assert.equal(result.totalMinutes, 830)
    assert.equal(result.rewatches, 2)
    assert.equal(result.watchedWithoutDate, 0)
    assert.deepEqual(result.months, { '2026-12': 2, '2026-11': 1 })
    assert.deepEqual(result.genres[0], { id: 'sci-fi', name: 'Фантастика', watched: 2, averageRating: 10 })
    assert.ok(result.genres.some((g) => g.id === 'thriller' && g.watched === 1 && g.averageRating === 9))
    assert.deepEqual(result.best.map((item) => item.id), ['b', 'a'])
})

const correct = {
    title: '  Дюна  ', description: '', kind: 'movie', status: 'planned',
    year: 2021, rating: 8, genre: 'sci-fi', favorite: false,
}
const is400 = (error: unknown) => error instanceof HttpError && error.status === 400

test('запись из одних обязательных полей проходит, остальные получают значения по умолчанию', () => {
    assert.deepEqual(parseCreateMedia(correct), {
        ...correct, title: 'Дюна', originalTitle: '', extraGenres: [],
        note: '', watchedOn: null, runtime: null,
        position: null, season: null, episode: null, seasonEpisodes: null,
        watchUrl: null, sourceId: null, episodes: {}, tmdbPoster: null, tmdbId: null, tmdbRating: null,
        director: '', cast: '', rewatchCount: 0,
    })
    assert.equal(parseCreateMedia({ ...correct, rating: null }).rating, null)
    assert.equal(parseCreateMedia({ ...correct, status: 'dropped' }).status, 'dropped')
})

test('неверная запись и связанные поля — ошибка 400', () => {
    assert.throws(() => parseCreateMedia(null), is400)
    assert.throws(() => parseCreateMedia({ ...correct, title: '  ' }), is400)
    assert.throws(() => parseCreateMedia({ ...correct, rating: 11 }), is400)
    assert.throws(() => parseCreateMedia({ ...correct, status: 'abc' }), is400)
    assert.throws(() => parseCreateMedia({ ...correct, season: 1.5 }), is400)
    assert.throws(() => parseCreateMedia({ ...correct, note: 5 }), is400)
    assert.throws(() => parseCreateMedia({ ...correct, watchedOn: '2026-02-30' }), is400)
    assert.throws(() => parseCreateMedia({ ...correct, watchUrl: 'javascript:alert(1)' }), is400)
    assert.throws(() => parseCreateMedia({ ...correct, watchUrl: 'http://site.example' }), is400)
    assert.throws(() => parseCreateMedia({ ...correct, sourceId: '435/../../evil' }), is400)
    assert.throws(() => parseCreateMedia({ ...correct, sourceId: 'abc' }), is400)
    assert.equal(parseCreateMedia({ ...correct, sourceId: ' 435 ' }).sourceId, '435')
    assert.equal(parseCreateMedia({ ...correct, sourceId: '   ' }).sourceId, null)
    assert.throws(() => parseCreateMedia({ ...correct, tmdbPoster: '//evil.example/a.jpg' }), is400)
    assert.throws(() => parseCreateMedia({ ...correct, tmdbPoster: '/../a.jpg' }), is400)
    assert.throws(() => parseCreateMedia({ ...correct, runtime: 90, position: 95 }), is400)
    assert.throws(() => parseCreateMedia({ ...correct, seasonEpisodes: 8, episode: 9 }), is400)
    assert.throws(() => parseCreateMedia({ ...correct, extraGenres: ['a', 'b', 'c', 'd', 'e', 'f'] }), is400)
    assert.equal(parseCreateMedia({ ...correct, runtime: 90, position: 90 }).position, 90)
    assert.deepEqual(
        parseCreateMedia({ ...correct, extraGenres: ['sci-fi', 'drama', 'drama'] }).extraGenres,
        ['drama'],
    )
    assert.equal(parseCreateMedia({ ...correct, tmdbPoster: '/aB1_c-2.jpg' }).tmdbPoster, '/aB1_c-2.jpg')
    assert.equal(parseCreateMedia({ ...correct, watchUrl: 'https://site.example/1' }).watchUrl, 'https://site.example/1')
})

test('галочки серий: порядок, повторы и негодные данные', () => {
    assert.deepEqual(parseCreateMedia({ ...correct, episodes: { 2: [3, 1, 3], 4: [] } }).episodes, { 2: [1, 3] })
    for (const episodes of [[], 'x', { 0: [1] }, { 101: [1] }, { a: [1] }, { 1: [0] }, { 1: [1.5] }, { 1: 5 }]) {
        assert.throws(() => parseCreateMedia({ ...correct, episodes }), is400)
    }
    const all = calculateMediaSummary([
        media({ kind: 'series', status: 'watching', episode: 2, runtime_min: 10, episodes: { 1: [1, 2, 3], 2: [1, 2] } }),
    ])
    assert.equal(all.seriesEpisodes, 5)
    assert.equal(all.seriesMinutes, 50)
})

test('старая копия с отдельной ссылкой на видео загружается', () => {
    const [item] = parseImport({ items: [{ ...correct, watchUrl: null, streamUrl: 'https://cdn.example/a.mp4' }] })
    assert.equal(item.watchUrl, 'https://cdn.example/a.mp4')
    assert.throws(() => parseImport({ items: [{ ...correct, streamUrl: 'javascript:alert(1)' }] }), is400)
})

test('чужой owner_id не принимается', () => {
    assert.throws(
        () => parseCreateMedia({ ...correct, owner_id: 'чужой' }),
        (error: unknown) => error instanceof HttpError && error.fields?.owner_id !== undefined,
    )
})

test('резервная копия: пустая, слишком большая и с ошибкой', () => {
    assert.throws(() => parseImport(null), is400)
    assert.throws(() => parseImport({ items: [] }), is400)
    assert.throws(() => parseImport({ items: Array(501).fill(correct) }), is400)
    assert.throws(() => parseImport({ items: [correct, { ...correct, year: 1 }] }), /Запись 2: year/)
    assert.equal(parseImport({ items: [correct] }).length, 1)
})

test('одинаковые записи узнаются без учёта регистра', () => {
    assert.equal(mediaKey(' ДЮНА ', 2021, 'movie'), mediaKey('Дюна', 2021, 'movie'))
    assert.notEqual(mediaKey('Дюна', 2021, 'movie'), mediaKey('Дюна', 1984, 'movie'))
})

test('фильтр по году, тепловая карта по дням и сравнение с TMDB', () => {
    const list = [
        media({ id: '1', title: 'А', rating: 10, tmdb_rating: 8.0, watched_on: '2026-05-10' }),
        media({ id: '2', title: 'Б', rating: 6, tmdb_rating: 8.5, watched_on: '2026-05-10' }),
        media({ id: '3', title: 'В', rating: 9, tmdb_rating: 7.5, watched_on: '2025-11-01' }),
    ]
    const all = calculateMediaSummary(list)
    assert.deepEqual(all.years, [2026, 2025])
    assert.equal(all.days['2026-05-10'], 2)
    assert.equal(all.vsTmdb.count, 3)
    assert.equal(all.vsTmdb.avgDiff, 0.3)
    assert.equal(all.vsTmdb.higher[0].id, '1')
    assert.equal(all.vsTmdb.lower[0].id, '2')

    const only2026 = calculateMediaSummary(list, 2026)
    assert.equal(only2026.watched, 2)
    assert.deepEqual(only2026.years, [2026, 2025])
    assert.equal(only2026.days['2025-11-01'], undefined)
})
