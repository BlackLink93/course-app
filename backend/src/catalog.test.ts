import test from 'node:test'
import assert from 'node:assert/strict'

process.env.SUPABASE_URL ??= 'http://localhost'
process.env.SUPABASE_PUBLISHABLE_KEY ??= 'test'
process.env.FRONTEND_ORIGIN ??= 'https://site.example'
process.env.TMDB_TOKEN = 'secret'
const {
    findPoster, findRecommendations, findTrailer, getCatalogDetails,
    getSeasonEpisodes, getSeriesReleases, pickMatch, pickRandomItems, pickTrailer, searchCatalog, shorten,
} = await import('./catalog.js')
const { clearCache } = await import('./cache.js')
const { findKinopoiskId, pickKinopoiskId } = await import('./kinopoisk.js')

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

test('поиск собирает все страницы без повторов и не больше пяти', async (t) => {
    clearCache()
    const pages: number[] = []
    t.mock.method(globalThis, 'fetch', async (input: string) => {
        const page = Number(new URL(input).searchParams.get('page'))
        pages.push(page)
        if (page === 3) return Response.json({}, { status: 500 })
        return Response.json({ total_pages: 9, results: [
            { id: 1, media_type: 'movie', title: 'Люди Икс', release_date: '2000-07-13' },
            { id: page * 10, media_type: 'movie', title: `Люди Икс ${page}` },
        ] })
    })
    const found = await searchCatalog('люди икс')
    assert.deepEqual(pages, [1, 2, 3, 4, 5])
    assert.deepEqual(found.map((entry) => entry.id), [1, 10, 20, 40, 50])
})

test('случайный выбор передаёт фильтры в TMDB и не падает без жанра у сериалов', async (t) => {
    clearCache()
    const calls: URL[] = []
    t.mock.method(globalThis, 'fetch', async (input: string) => {
        calls.push(new URL(input))
        return Response.json({ total_pages: 1, results: [
            { id: 3, title: 'Комедия', release_date: '2001-01-01', genre_ids: [35, 18], overview: 'О чём' },
        ] })
    })
    const [found] = await pickRandomItems({ kind: 'movie', genre: 'comedy', minutes: 100 })
    assert.equal(calls[0].pathname, '/3/discover/movie')
    assert.equal(calls[0].searchParams.get('with_genres'), '35')
    assert.equal(calls[0].searchParams.get('with_runtime.lte'), '100')
    assert.deepEqual([found.id, found.genres, found.description], [3, ['comedy', 'drama'], 'О чём'])
    assert.deepEqual(await pickRandomItems({ kind: 'series', genre: 'horror', minutes: null }), [])
    // Без вида «ужасы» находятся среди фильмов.
    assert.equal((await pickRandomItems({ kind: null, genre: 'horror', minutes: null }))[0].kind, 'movie')
})

test('ответы кинобазы, кэш, прямой tmdb_id, титры и рекомендации', async (t) => {
    clearCache()
    const calls: { url: URL; auth: string }[] = []
    const answers: Record<string, unknown> = {
        '/3/search/multi': { results: [
            { id: 5, media_type: 'person', name: 'Актёр' },
            { id: 7, media_type: 'tv', name: 'Декстер', original_name: 'Dexter', first_air_date: '2006-10-01', poster_path: '/d.jpg', vote_average: 8.21, vote_count: 100 },
            { id: 8, media_type: 'movie', title: 'Драйв', original_title: 'Drive', release_date: '', poster_path: '//evil/x.jpg' },
        ] },
        '/3/tv/7': {
            id: 7, name: 'Декстер', original_name: 'Dexter', first_air_date: '2006-10-01',
            overview: 'Описание', poster_path: '/d.jpg', vote_average: 8.24, vote_count: 500,
            genres: [{ id: 37 }, { id: 80 }, { id: 18 }], episode_run_time: [],
            created_by: [{ name: 'James Manos Jr.' }],
            credits: { cast: [{ name: 'Michael C. Hall' }, { name: 'Jennifer Carpenter' }] },
            seasons: [{ season_number: 0, episode_count: 50 }, { season_number: 1, episode_count: 12 }],
            last_episode_to_air: { air_date: '2026-12-27', season_number: 2, episode_number: 5 },
            next_episode_to_air: { air_date: 'скоро', season_number: 2, episode_number: 6 },
        },
        '/3/search/tv': { results: [{ id: 7, name: 'Декстер', first_air_date: '2006-10-01', poster_path: '/d.jpg' }] },
        '/3/tv/7/videos': { results: [{ key: 'abcdefghijk', site: 'YouTube', type: 'Trailer', iso_639_1: 'ru' }] },
        '/3/tv/7/recommendations': { results: [{ id: 9, name: 'Ганнибал', original_name: 'Hannibal', first_air_date: '2013-04-04', poster_path: '/h.jpg' }] },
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

    // Повторный поиск берётся из кэша.
    const countAfterFirst = calls.length
    await searchCatalog('дек')
    assert.equal(calls.length, countAfterFirst)

    // Дата в чужом виде не проходит.
    assert.deepEqual(await getSeriesReleases(7),
        { last: { date: '2026-12-27', season: 2, episode: 5 }, next: null })

    const details = await getCatalogDetails('series', 7)
    assert.equal(details.genre, 'crime')
    assert.deepEqual(details.genres, ['crime', 'drama'])
    assert.equal(details.tmdbRating, 8.2)
    assert.equal(details.director, 'James Manos Jr.')
    assert.equal(details.cast, 'Michael C. Hall, Jennifer Carpenter')
    assert.equal(details.runtime, null)
    assert.deepEqual(details.seasons, { 1: 12 })
    assert.equal(await findPoster('ДЕКСТЕР', 2006, 'series'), '/d.jpg')
    await assert.rejects(getCatalogDetails('movie', 99), { status: 404 })

    // С tmdbId трейлер запрашивается напрямую без /search/tv.
    const beforeTrailer = calls.length
    assert.deepEqual(await findTrailer('Любое', 1900, 'series', null, 7), { key: 'abcdefghijk', russian: true })
    assert.equal(calls[beforeTrailer].url.pathname, '/3/tv/7/videos')

    // Рекомендации по tmdbId.
    const recs = await findRecommendations('Декстер', 2006, 'series', null, 7)
    assert.equal(recs.tmdbId, 7)
    assert.equal(recs.items[0].title, 'Ганнибал')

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

test('номер на Кинопоиске: поиск по TMDB, кэш и негодные значения', async (t) => {
    clearCache()
    const calls: URL[] = []
    const claim = (value: unknown, rank = 'normal') => ({ rank, mainsnak: { datavalue: { value } } })
    t.mock.method(globalThis, 'fetch', async (input: string, init: RequestInit) => {
        const url = new URL(input)
        calls.push(url)
        // Ключ TMDB в чужой сервис не уходит.
        assert.equal(new Headers(init.headers).get('authorization'), null)
        if (url.searchParams.get('action') === 'query') {
            const known = url.searchParams.get('srsearch') === 'haswbstatement:P4947=438631'
            return Response.json({ query: { search: known ? [{ title: 'Q60834962' }] : [] } })
        }
        return Response.json({ claims: { P2603: [claim('409424')] } })
    })
    assert.equal(await findKinopoiskId('movie', 438631), '409424')
    assert.equal(await findKinopoiskId('movie', 438631), '409424')
    assert.equal(calls.length, 2)
    assert.equal(await findKinopoiskId('series', 438631), null)

    assert.equal(pickKinopoiskId([claim('1'), claim('2', 'preferred'), claim('3', 'deprecated')]), '2')
    assert.equal(pickKinopoiskId([claim('../evil'), claim(5), {}]), null)
})

test('серии сезона: чужие и битые данные не проходят', async (t) => {
    clearCache()
    t.mock.method(globalThis, 'fetch', async () => Response.json({ episodes: [
        { episode_number: 1, name: 'Пилот', air_date: '2008-01-20' },
        { episode_number: 2, air_date: '' },
        { episode_number: 0, name: 'Спецвыпуск' }, { name: 'Без номера' },
    ] }))
    assert.deepEqual(await getSeasonEpisodes(1, 1), [
        { episode: 1, name: 'Пилот', date: '2008-01-20' }, { episode: 2, name: '', date: null },
    ])
})
