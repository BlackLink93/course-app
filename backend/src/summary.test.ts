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
    assert.equal(result.averageRating, null)
    assert.deepEqual(result.ratings, Array(10).fill(0))
    assert.deepEqual(result.best, [])
})

test('средняя только по просмотренным с оценкой, с округлением', () => {
    const result = calculateMediaSummary([
        media({ rating: 8 }), media({ rating: 7 }), media({ rating: 7 }),
        media({ rating: null }), media({ status: 'planned', rating: 1 }),
    ])
    assert.equal(result.total, 5)
    assert.equal(result.watched, 4)
    assert.equal(result.averageRating, 7.3)
    assert.equal(result.ratings[6], 2)
    assert.equal(result.ratings[0], 0)
})

test('жанры, месяцы, минуты и лучшие', () => {
    const scifi = { id: 'sci-fi', name: 'Фантастика' }
    const result = calculateMediaSummary([
        media({ id: 'a', title: 'А', rating: 9, runtime_min: 120, watched_on: '2026-12-01' }),
        media({ id: 'b', title: 'Б', rating: 10, runtime_min: 90, watched_on: '2026-12-31', genres: scifi }),
        media({ id: 'c', title: 'В', kind: 'series', runtime_min: 50, watched_on: '2026-11-05', genres: scifi }),
        media({ id: 'd', status: 'watching', watched_on: '2026-11-05', runtime_min: 100 }),
    ])
    assert.equal(result.movieMinutes, 210)
    assert.deepEqual(result.months, { '2026-12': 2, '2026-11': 1 })
    assert.deepEqual(result.genres[0], { id: 'sci-fi', name: 'Фантастика', watched: 2, averageRating: 10 })
    assert.deepEqual(result.best.map((item) => item.id), ['b', 'a'])
})

const correct = {
    title: '  Дюна  ', description: '', kind: 'movie', status: 'planned',
    year: 2021, rating: 8, genre: 'sci-fi', favorite: false,
}
const is400 = (error: unknown) => error instanceof HttpError && error.status === 400

test('запись из одних обязательных полей проходит, остальные получают значения по умолчанию', () => {
    assert.deepEqual(parseCreateMedia(correct), {
        ...correct, title: 'Дюна', note: '', watchedOn: null, runtime: null,
        position: null, season: null, episode: null, seasonEpisodes: null,
        watchUrl: null, tmdbPoster: null,
    })
    assert.equal(parseCreateMedia({ ...correct, rating: null }).rating, null)
})

test('неверная запись — ошибка 400', () => {
    assert.throws(() => parseCreateMedia(null), is400)
    assert.throws(() => parseCreateMedia({ ...correct, title: '  ' }), is400)
    assert.throws(() => parseCreateMedia({ ...correct, rating: 11 }), is400)
    assert.throws(() => parseCreateMedia({ ...correct, status: 'abc' }), is400)
    assert.throws(() => parseCreateMedia({ ...correct, season: 1.5 }), is400)
    assert.throws(() => parseCreateMedia({ ...correct, note: 5 }), is400)
    assert.throws(() => parseCreateMedia({ ...correct, watchedOn: '2026-02-30' }), is400)
    assert.throws(() => parseCreateMedia({ ...correct, watchUrl: 'javascript:alert(1)' }), is400)
    assert.throws(() => parseCreateMedia({ ...correct, watchUrl: 'http://site.example' }), is400)
    assert.throws(() => parseCreateMedia({ ...correct, tmdbPoster: '//evil.example/a.jpg' }), is400)
    assert.throws(() => parseCreateMedia({ ...correct, tmdbPoster: '/../a.jpg' }), is400)
    assert.equal(parseCreateMedia({ ...correct, tmdbPoster: '/aB1_c-2.jpg' }).tmdbPoster, '/aB1_c-2.jpg')
    assert.equal(parseCreateMedia({ ...correct, watchUrl: 'https://site.example/1' }).watchUrl, 'https://site.example/1')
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
