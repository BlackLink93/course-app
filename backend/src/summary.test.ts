import test from 'node:test'
import assert from 'node:assert/strict'
import { calculateMediaSummary } from './summary.js'
import { HttpError, parseCreateMedia } from './validation.js'

test('пустой список', () => {
    assert.deepEqual(calculateMediaSummary([]), {
        total: 0, watched: 0, averageRating: null,
    })
})

test('средняя только по просмотренным, с округлением', () => {
    const result = calculateMediaSummary([
        { status: 'watched', rating: 8 },
        { status: 'watched', rating: 7 },
        { status: 'watched', rating: 7 },
        { status: 'planned', rating: 1 },
    ])
    assert.deepEqual(result, { total: 4, watched: 3, averageRating: 7.3 })
})

test('нет просмотренных — средняя null', () => {
    const result = calculateMediaSummary([
        { status: 'planned', rating: 5 },
        { status: 'watching', rating: 9 },
    ])
    assert.deepEqual(result, { total: 2, watched: 0, averageRating: null })
})

const correct = {
    title: '  Дюна  ', description: '', kind: 'movie', status: 'planned',
    year: 2021, rating: 8, genre: 'sci-fi', favorite: false,
}

test('правильная запись проходит, пробелы по краям обрезаются', () => {
    assert.deepEqual(parseCreateMedia(correct), { ...correct, title: 'Дюна' })
})

test('неверная запись — ошибка 400', () => {
    const is400 = (error: unknown) => error instanceof HttpError && error.status === 400
    assert.throws(() => parseCreateMedia(null), is400)
    assert.throws(() => parseCreateMedia({ ...correct, title: 'А' }), is400)
    assert.throws(() => parseCreateMedia({ ...correct, rating: 11 }), is400)
    assert.throws(() => parseCreateMedia({ ...correct, status: 'abc' }), is400)
})

test('чужой owner_id не принимается', () => {
    assert.throws(
        () => parseCreateMedia({ ...correct, owner_id: 'чужой' }),
        (error: unknown) => error instanceof HttpError && error.fields?.owner_id !== undefined,
    )
})