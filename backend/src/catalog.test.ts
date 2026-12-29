import test from 'node:test'
import assert from 'node:assert/strict'

process.env.SUPABASE_URL ??= 'http://localhost'
process.env.SUPABASE_PUBLISHABLE_KEY ??= 'test'
process.env.FRONTEND_ORIGIN ??= 'https://site.example'
process.env.TMDB_TOKEN = 'secret'
const { findPoster, findTrailer, getCatalogDetails, pickMatch, pickTrailer, searchCatalog, shorten } = await import('./catalog.js')

const item = {
    id: 1, kind: 'movie' as const, title: 'Дюна: Часть третья', originalTitle: 'Dune: Part Three',
    year: 2026, poster: '/a.jpg',
}

test('постер подбирается только для того же фильма', () => {
    assert.equal(pickMatch([item], 'дюна — часть Третья', 2026)?.id, 1)
    assert.equal(pickMatch([item], 'Dune: Part Three', 2025)?.id, 1)
    assert.equal(pickMatch([item], 'Дюна', 2026), null)
    assert.equal(pickMatch([item], 'Дюна: Часть третья', 1984), null)
    const older = { ...item, id: 2, year: 2025 }
    assert.equal(pickMatch([older, item], item.title, 2026)?.id, 1)
})

test('длинное описание обрезается по предложению', () => {
    assert.equal(shorten('Коротко.'), 'Коротко.')
    const long = `${'а'.repeat(300)}. ${'б'.repeat(300)}`
    assert.equal(shorten(long), `${'а'.repeat(300)}.`)
    assert.ok(shorten('слово '.repeat(200)).length <= 500)
})

test('ответы кинобазы разбираются, люди отбрасываются, ключ уходит в заголовке', async (t) => {
    const calls: { url: URL; auth: string }[] = []
    const answers: Record<string, unknown> = {
        '/3/search/multi': { results: [
            { id: 5, media_type: 'person', name: 'Актёр' },
            { id: 7, media_type: 'tv', name: 'Декстер', original_name: 'Dexter', first_air_date: '2006-10-01', poster_path: '/d.jpg' },
            { id: 8, media_type: 'movie', title: 'Драйв', original_title: 'Drive', release_date: '', poster_path: '//evil/x.jpg' },
        ] },
        '/3/tv/7': {
            id: 7, name: 'Декстер', first_air_date: '2006-10-01', overview: 'Описание', poster_path: '/d.jpg',
            genres: [{ id: 37 }, { id: 80 }], episode_run_time: [],
            seasons: [{ season_number: 0, episode_count: 50 }, { season_number: 1, episode_count: 12 }],
        },
        '/3/search/tv': { results: [{ id: 7, name: 'Декстер', first_air_date: '2006-10-01', poster_path: '/d.jpg' }] },
    }
    t.mock.method(globalThis, 'fetch', async (input: string, init: RequestInit) => {
        const url = new URL(input)
        calls.push({ url, auth: new Headers(init.headers).get('authorization') ?? '' })
        return Response.json(answers[url.pathname] ?? {}, { status: answers[url.pathname] ? 200 : 404 })
    })

    const found = await searchCatalog('Дек')
    assert.deepEqual(found.map((entry) => [entry.kind, entry.year, entry.poster]),
        [['series', 2006, '/d.jpg'], ['movie', null, null]])
    assert.equal(calls[0].auth, 'Bearer secret')
    assert.ok(!calls[0].url.href.includes('secret'))

    const details = await getCatalogDetails('series', 7)
    assert.equal(details.genre, 'crime')
    assert.equal(details.runtime, null)
    assert.deepEqual(details.seasons, { 1: 12 })
    assert.equal(await findPoster('ДЕКСТЕР', 2006, 'series'), '/d.jpg')
    await assert.rejects(getCatalogDetails('movie', 99), { status: 404 })

    answers['/3/tv/7/videos'] = { results: [{ key: 'abcdefghijk', site: 'YouTube', type: 'Trailer', iso_639_1: 'ru' }] }
    assert.deepEqual(await findTrailer('Декстер', 2006, 'series', null), { key: 'abcdefghijk', russian: true })
    // Название изменили, но постер тот же — фильм найден.
    assert.ok(await findTrailer('Мой Декстер', 1990, 'series', '/d.jpg'))
    assert.equal(await findTrailer('Другое', 2006, 'series', null), null)
})

test('трейлер: сначала русский, чужие площадки и странные ключи отбрасываются', () => {
    const video = (key: string, type: string, iso_639_1: string, site = 'YouTube') => ({ key, type, iso_639_1, site })
    assert.equal(pickTrailer([video('teaser-ru1', 'Teaser', 'ru'), video('trailer-en', 'Trailer', 'en'),
        video('trailer-ru', 'Trailer', 'ru')])?.key, 'trailer-ru')
    assert.equal(pickTrailer([video('teaser-ru1', 'Teaser', 'ru'), video('trailer-en', 'Trailer', 'en')])?.key, 'trailer-en')
    assert.equal(pickTrailer([video('123456789', 'Trailer', 'ru', 'Vimeo'), video('a/../b?x=1', 'Trailer', 'ru'),
        video('featurette', 'Featurette', 'ru')]), null)
})
