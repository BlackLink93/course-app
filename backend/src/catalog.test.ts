import test from 'node:test'
import assert from 'node:assert/strict'

process.env.SUPABASE_URL ??= 'http://localhost'
process.env.SUPABASE_PUBLISHABLE_KEY ??= 'test'
process.env.FRONTEND_ORIGIN ??= 'https://site.example'
process.env.KINOPOISK_API_KEY = 'secret'
process.env.YOUTUBE_API_KEY = 'youtube-key'
process.env.TMDB_TOKEN = 'tmdb'
const {
    findCatalogTrailer, findPoster, findRecommendations, findTrailer, getCatalogDetails,
    getSeasonEpisodes, getSeriesReleases, pickMatch, pickRandomItems, pickTrailers, searchCatalog, shorten,
} = await import('./catalog.js')
const { isRussianTrailer } = await import('./youtube.js')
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

const kinopoiskPoster = 'https://cdnabc.svc.cdn.yandex.net/get-kinopoisk-image/1/a-b/300x450'
const film = {
    id: 42664, name: 'Иван Васильевич меняет профессию', type: 'movie', isSeries: false, year: 1973,
    poster: { previewUrl: kinopoiskPoster }, rating: { kp: 8.83 }, movieLength: 88,
    genres: [{ name: 'фантастика' }, { name: 'комедия' }],
    persons: [{ name: 'Леонид Гайдай', enProfession: 'director' }, { name: 'Юрий Яковлев', enProfession: 'actor' }],
}

test('поиск: ключ в заголовке, ответ из кэша, чужой постер не проходит', async (t) => {
    clearCache()
    const calls: [URL, Headers][] = []
    t.mock.method(globalThis, 'fetch', async (input: string, init: RequestInit) => {
        calls.push([new URL(input), new Headers(init.headers)])
        return Response.json({ docs: [film,
            { id: 7, name: 'Другой', year: 2000, poster: { previewUrl: 'https://evil.example/a.jpg' } },
            { id: 8, name: '' }] })
    })
    const found = await searchCatalog('Иван')
    await searchCatalog('иван')
    assert.equal(calls.length, 1)
    assert.equal(calls[0][1].get('x-api-key'), 'secret')
    assert.equal(calls[0][0].searchParams.get('query'), 'Иван')
    assert.deepEqual(found.map(({ id, poster, tmdbRating }) => [id, poster, tmdbRating]),
        [[42664, kinopoiskPoster, 8.8], [7, null, null]])
})

const anyFilm = {
    kind: null, genre: null, minutes: null, fame: 'known', country: null, from: null, to: null, rating: 7,
} as const

test('случайный выбор передаёт фильтры', async (t) => {
    clearCache()
    const calls: URL[] = []
    t.mock.method(globalThis, 'fetch', async (input: string) => {
        calls.push(new URL(input))
        return Response.json({ docs: [{ ...film, votes: { kp: 900_000 }, countries: [{ name: 'СССР' }] }], pages: 1 })
    })
    const filter = { ...anyFilm, kind: 'movie', genre: 'comedy', minutes: 90, country: 'ussr', from: 1970, to: 1979 } as const
    const [picked] = await pickRandomItems(filter)
    const query = calls[0].searchParams
    assert.equal(query.get('genres.name'), 'комедия')
    assert.equal(query.get('movieLength'), '1-90')
    assert.equal(query.get('isSeries'), 'false')
    assert.equal(query.get('countries.name'), 'СССР')
    assert.equal(query.get('year'), '1970-1979')
    assert.equal(query.get('rating.kp'), '7-10')
    assert.equal(query.get('sortField'), 'votes.kp')
    assert.deepEqual(picked.genres, ['sci-fi', 'comedy'])
    assert.deepEqual(picked.countries, ['СССР'])
    assert.equal(picked.runtime, 88)
    // Второй раз ответ берётся из памяти.
    await pickRandomItems(filter)
    assert.equal(calls.length, 1)
})

test('случайный выбор не советует неизвестное, концерты и ещё не вышедшее', async (t) => {
    clearCache()
    const known = { ...film, votes: { kp: 160_000, imdb: 20_000 } }
    t.mock.method(globalThis, 'fetch', async () => Response.json({
        docs: [
            known,
            { ...known, id: 2, votes: { kp: 900 } },
            { ...known, id: 3, votes: undefined },
            { ...known, id: 5, votes: { kp: 160_000, imdb: 300 } },
            { ...known, id: 6, movieLength: 10 },
            { ...known, id: 4, genres: [{ name: 'концерт' }] },
        ],
        pages: 1,
    }))
    assert.deepEqual((await pickRandomItems(anyFilm)).map(({ id }) => id), [film.id])
    // Выбрали страну — мировая известность уже не нужна.
    const local = await pickRandomItems({ ...anyFilm, country: 'russia' })
    assert.deepEqual(local.map(({ id }) => id).sort((a, b) => a - b), [5, film.id])
    assert.deepEqual(await pickRandomItems({ ...anyFilm, from: 2999 }), [])
})

test('случайный выбор не просит больше десяти страниц и переживает сбой дальней', async (t) => {
    clearCache()
    const pages: number[] = []
    t.mock.method(Math, 'random', () => 0.999)
    t.mock.method(globalThis, 'fetch', async (input: string) => {
        const page = Number(new URL(input).searchParams.get('page'))
        pages.push(page)
        if (page > 1) return Response.json({}, { status: 403 })
        return Response.json({ docs: [{ ...film, votes: { kp: 160_000, imdb: 20_000 } }], pages: 40 })
    })
    assert.equal((await pickRandomItems(anyFilm)).length, 1)
    assert.deepEqual(pages, [1, 10])
})

test('подробности и подбор по названию', async (t) => {
    clearCache()
    t.mock.method(globalThis, 'fetch', async (input: string) => {
        const { pathname } = new URL(input)
        if (pathname === '/v1.4/movie/search') return Response.json({ docs: [film] })
        if (pathname === '/v1.4/movie/42664') return Response.json({ ...film })
        return Response.json({}, { status: 404 })
    })
    const details = await getCatalogDetails('movie', 42664)
    assert.equal(details.kinopoiskId, '42664')
    assert.equal(details.director, 'Леонид Гайдай')
    assert.equal(details.runtime, 88)
    await assert.rejects(getCatalogDetails('movie', 99), { status: 404 })
    assert.equal(await findPoster(film.name, 1973, 'movie'), kinopoiskPoster)
    // Первый попавшийся фильм с другим названием не подставляем.
    assert.equal(await findPoster('Моё домашнее видео', 1973, 'movie'), null)
    assert.deepEqual(await findRecommendations('Моё домашнее видео', 1973, 'movie', null), { items: [], tmdbId: null })
})

test('трейлер: сначала русский, чужие площадки и странные ключи отбрасываются', () => {
    const video = (key: string, type: string, iso_639_1: string, site = 'YouTube') => ({ key, type, iso_639_1, site })
    assert.equal(pickTrailers([video('teaser-ru1', 'Teaser', 'ru'), video('trailer-en', 'Trailer', 'en'),
        video('trailer-ru', 'Trailer', 'ru')])?.key, 'trailer-ru')
    assert.equal(pickTrailers([video('teaser-ru1', 'Teaser', 'ru'), video('trailer-en', 'Trailer', 'en')])?.key, 'teaser-ru1')
    assert.equal(pickTrailers([video('123456789', 'Trailer', 'ru', 'Vimeo'), video('a/../b?x=1', 'Trailer', 'ru'),
        video('featurette', 'Featurette', 'ru')]), null)
})

test('трейлер: русская озвучка раньше субтитров, Кинопоиск дополняет TMDB', async (t) => {
    clearCache()
    t.mock.method(globalThis, 'fetch', async (input: string) => {
        const { pathname } = new URL(input)
        if (pathname === '/v1.4/movie/42664') return Response.json({ ...film, videos: { trailers: [
            { url: 'https://www.youtube.com/embed/dubbed-one', name: 'Трейлер (дублированный)' },
            { url: 'https://evil.example/embed/foreign-one', name: 'Трейлер (дублированный)' },
            { url: 'https://youtu.be/subtitles', name: 'Трейлер' },
        ] } })
        if (pathname === '/3/search/movie') return Response.json({ results: [{ id: 5, title: film.name, release_date: '1973-01-01' }] })
        return Response.json({ results: [
            { key: 'original-1', site: 'YouTube', type: 'Trailer', iso_639_1: 'en', official: true },
            { key: 'subtitles', site: 'YouTube', type: 'Trailer', iso_639_1: 'ru', name: 'Трейлер (русские субтитры)' },
        ] })
    })
    const found = await findCatalogTrailer('movie', 42664)
    assert.deepEqual([found?.key, ...(found?.spare ?? []).map(({ key }) => key)], ['dubbed-one', 'subtitles', 'original-1'])
})

test('трейлер: ищем в TMDB по названию и году, запасные идут следом', async (t) => {
    clearCache()
    const calls: URL[] = []
    t.mock.method(globalThis, 'fetch', async (input: string, init: RequestInit) => {
        const url = new URL(input)
        calls.push(url)
        // Ключ Кинопоиска в TMDB не уходит.
        assert.equal(new Headers(init.headers).get('x-api-key'), null)
        if (url.pathname === '/3/search/movie') {
            return Response.json({ results: [
                { id: 1, title: 'Мстители: Финал', original_title: 'Fan film', release_date: '2009-01-01' },
                ...(url.searchParams.get('query') === 'Avengers: Endgame'
                    ? [{ id: 2, title: 'Мстители: Финал', original_title: 'Avengers: Endgame', release_date: '2019-04-24' }] : []),
            ] })
        }
        assert.equal(url.pathname, '/3/movie/2/videos')
        const video = { site: 'YouTube', type: 'Trailer' }
        return Response.json({ results: [
            { ...video, key: 'english-one', iso_639_1: 'en' }, { ...video, key: 'russian-one', iso_639_1: 'ru' },
        ] })
    })
    const wanted = { key: 'russian-one', russian: true, spare: [{ key: 'english-one', russian: false }] }
    assert.deepEqual(await findTrailer('Мстители: Финал', 2019, 'movie', 'Avengers: Endgame'), wanted)
    await findTrailer('Мстители: Финал', 2019, 'movie', 'Avengers: Endgame')
    assert.equal(calls.length, 3)
    assert.equal(await findTrailer('Мстители: Финал', 2019, 'movie'), null)
})

test('поиск на YouTube: чужие фильмы и обзоры отбрасываются', () => {
    assert.ok(isRussianTrailer('Джуманджи (1995) - Русский трейлер', 'Джуманджи', 1995))
    assert.ok(isRussianTrailer('Дело Коллини &quot;трейлер&quot;', 'Дело Коллини', 2019))
    assert.ok(!isRussianTrailer('Джуманджи: Зов джунглей - трейлер 2017', 'Джуманджи', 1995))
    assert.ok(!isRussianTrailer('Джуманджи трейлер', 'Джуманджи', 1995))
    assert.ok(!isRussianTrailer('Дело Коллини 2019 обзор трейлера', 'Дело Коллини', 2019))
    assert.ok(!isRussianTrailer('Дело Коллини 2019', 'Дело Коллини', 2019))
})

test('YouTube спрашиваем, только когда русского трейлера нет, ключ идёт заголовком', async (t) => {
    clearCache()
    const searches: URL[] = []
    let language = 'en'
    t.mock.method(globalThis, 'fetch', async (input: string, init: RequestInit) => {
        const url = new URL(input)
        if (url.hostname === 'www.googleapis.com') {
            searches.push(url)
            assert.equal(new Headers(init.headers).get('x-goog-api-key'), 'youtube-key')
            return Response.json({ items: [{ id: { videoId: 'found-on-yt' }, snippet: { title: 'Дело Коллини (2019) трейлер' } }] })
        }
        if (url.pathname === '/3/search/movie') {
            return Response.json({ results: [{ id: 9, title: url.searchParams.get('query'), release_date: '2019-01-01' }] })
        }
        return Response.json({ results: [{ key: 'from-tmdb', site: 'YouTube', type: 'Trailer', iso_639_1: language }] })
    })
    assert.equal((await findTrailer('Дело Коллини', 2019, 'movie'))?.key, 'found-on-yt')
    assert.ok(!searches[0].href.includes('youtube-key'))
    language = 'ru'
    assert.equal((await findTrailer('Другой фильм', 2019, 'movie'))?.key, 'from-tmdb')
    assert.equal(searches.length, 1)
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

test('серии сезона: битые данные не проходят', async (t) => {
    clearCache()
    t.mock.method(globalThis, 'fetch', async () => Response.json({ docs: [{ number: 1, episodes: [
        { number: 1, name: 'Пилот', airDate: '2008-01-20T00:00:00.000Z' }, { number: 2 },
        { number: 0, name: 'Спецвыпуск' }, { name: 'Без номера' },
    ] }] }))
    assert.deepEqual(await getSeasonEpisodes(1, 1), [
        { episode: 1, name: 'Пилот', date: '2008-01-20' }, { episode: 2, name: '', date: null },
    ])
})

test('даты серий: последняя вышедшая, ближайшая будущая и число серий', async (t) => {
    clearCache()
    const day = (shift: number) => new Date(Date.now() + shift * 86_400_000).toISOString()
    t.mock.method(globalThis, 'fetch', async (input: string) => new URL(input).pathname === '/v1.4/season'
        ? Response.json({ docs: [
            { number: 2, episodes: [{ number: 3, airDate: day(9) }, { number: 1, airDate: day(-5) }, { number: 2, airDate: day(2) }, { number: 4 }] },
            { number: 0, episodes: [{ number: 1, airDate: day(1) }] },
            { number: 1, episodes: [{ number: 1, airDate: '2020-01-01' }] },
        ] })
        : Response.json({ id: 5, name: 'Сериал', isSeries: true }))
    const { last, next } = await getSeriesReleases(5)
    assert.deepEqual([last?.season, last?.episode, next?.season, next?.episode], [2, 1, 2, 2])
    assert.deepEqual((await getCatalogDetails('series', 5)).seasons, { 1: 1, 2: 4 })
})
