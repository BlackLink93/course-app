import test from 'node:test'
import assert from 'node:assert/strict'
import { calculateMediaSummary } from './summary.js'
import { HttpError, parseSummaryBody } from './validation.js'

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

test('неверное тело — ошибка 400', () => {
    const is400 = (error: unknown) => error instanceof HttpError && error.status === 400
    assert.throws(() => parseSummaryBody(null), is400)
    assert.throws(() => parseSummaryBody({ items: 'abc' }), is400)
    assert.throws(() => parseSummaryBody({ items: [{ status: 'abc', rating: 5 }] }), is400)
    assert.throws(() => parseSummaryBody({ items: [{ status: 'watched', rating: 11 }] }), is400)
})