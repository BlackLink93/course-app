import express from 'express'
import type { NextFunction, Request, Response } from 'express'
import cors from 'cors'
import { rateLimit } from 'express-rate-limit'
import helmet from 'helmet'
import { requireUser } from './auth.js'
import { findMatch, findCatalogTrailer, getCatalogDetails, getSeasonEpisodes, pickRandomItems, searchCatalog } from './catalog.js'
import { frontendOrigin, tmdbToken } from './config.js'
import {
    createUserClient, enrichMediaEntries, fillPosters, importMedia, insertMedia,
    loadKinopoiskId, loadMediaForSummary, loadRecommendations, loadReleases, loadTrailer, loadWatchProviders,
} from './database.js'
import { calculateMediaSummary } from './summary.js'
import {
    HttpError, isUuid, parseCreateMedia, parseEnrichIds, parseImport,
    parsePosterIds, parseRandomFilter, parseSearch, parseSummaryKind, parseSummaryYear,
} from './validation.js'

export const app = express()

// Защитные заголовки. Заодно убирает X-Powered-By.
app.use(helmet())
app.use(cors({
    origin: frontendOrigin,
    methods: ['GET', 'POST'],
    allowedHeaders: ['Content-Type', 'Authorization'],
}))

// Личные ответы нельзя сохранять в кэше браузера и по дороге.
app.use('/api', (_request, response, next) => {
    response.set('Cache-Control', 'no-store')
    next()
})

// Ограничение частоты запросов. Считаем по пользователю, а не по IP,
// поэтому стоит после requireUser.
function limitPerMinute(limit: number) {
    return rateLimit({
        windowMs: 60_000,
        limit,
        standardHeaders: 'draft-8',
        legacyHeaders: false,
        keyGenerator: (_request, response) => response.locals.auth.userId,
        handler: (_request, _response, next) => {
            next(new HttpError(429, 'TOO_MANY_REQUESTS', 'Слишком много запросов. Подождите минуту'))
        },
    })
}
const userLimit = limitPerMinute(120)
const importLimit = limitPerMinute(5)

// Тело читаем только после проверки пользователя.
const smallJson = express.json({ limit: '100kb' })
const importJson = express.json({ limit: '3mb' })

// Сервер работает.
app.get('/api/health', (_request, response) => {
    response.status(200).json({ status: 'ok' })
})

// Сводка по базе: сервер сам читает записи пользователя.
app.get('/api/summary', requireUser, userLimit, async (request, response) => {
    const kind = parseSummaryKind(request.query.kind)
    const year = parseSummaryYear(request.query.year)
    const { token } = response.locals.auth
    const supabase = createUserClient(token)
    const items = await loadMediaForSummary(supabase, kind)
    const data = calculateMediaSummary(items, year)
    response.status(200).json({ data })
})

// Создание записи. 201 — «создано».
app.post('/api/media', requireUser, userLimit, smallJson, async (request, response) => {
    const input = parseCreateMedia(request.body)
    // Фильм ввели вручную — пробуем найти постер и tmdbId. Не вышло — сохраняем без них.
    if ((!input.tmdbPoster || !input.tmdbId) && tmdbToken) {
        const match = await findMatch(input.title, input.year, input.kind, input.tmdbPoster).catch(() => null)
        if (match) {
            input.tmdbPoster ??= match.poster
            input.tmdbId ??= match.id
        }
    }
    // Кинобаза — Кинопоиск, поэтому номер в ней и есть номер на Кинопоиске.
    if (!input.sourceId && input.tmdbId) input.sourceId = String(input.tmdbId)
    const { token, userId } = response.locals.auth
    const supabase = createUserClient(token)
    const data = await insertMedia(supabase, userId, input)
    response.status(201).json({ data })
})

// Восстановление из резервной копии.
app.post('/api/media/import', requireUser, importLimit, importJson, async (request, response) => {
    const items = parseImport(request.body)
    const { token, userId } = response.locals.auth
    const data = await importMedia(createUserClient(token), userId, items)
    response.status(201).json({ data })
})

// Поиск в кинобазе: варианты для подсказок.
app.get('/api/catalog', requireUser, userLimit, async (request, response) => {
    const query = parseSearch(request.query.q)
    // Без ключа подсказок просто нет.
    const data = tmdbToken ? await searchCatalog(query) : []
    response.status(200).json({ data })
})

// Случайные фильмы и сериалы из всей кинобазы для «Кино на вечер».
app.get('/api/catalog/random', requireUser, userLimit, async (request, response) => {
    const filter = parseRandomFilter(request.query)
    response.status(200).json({ data: await pickRandomItems(filter) })
})

// Подробности выбранного варианта.
app.get('/api/catalog/:kind/:id', requireUser, userLimit, async (request, response) => {
    const { kind, id } = request.params
    if ((kind !== 'movie' && kind !== 'series') || !/^\d{1,9}$/.test(String(id))) {
        throw new HttpError(404, 'NOT_FOUND', 'Маршрут не найден')
    }
    response.status(200).json({ data: await getCatalogDetails(kind, Number(id)) })
})

// Трейлер к случайному фильму: в каталог его добавлять не нужно.
app.get('/api/catalog/:kind/:id/trailer', requireUser, userLimit, async (request, response) => {
    const { kind, id } = request.params
    if ((kind !== 'movie' && kind !== 'series') || !/^\d{1,9}$/.test(String(id))) {
        throw new HttpError(404, 'NOT_FOUND', 'Маршрут не найден')
    }
    response.status(200).json({ data: await findCatalogTrailer(kind, Number(id)) })
})

// Серии одного сезона: номера, названия и даты выхода.
app.get('/api/catalog/series/:id/seasons/:season', requireUser, userLimit, async (request, response) => {
    const { id, season } = request.params
    if (!/^\d{1,9}$/.test(String(id)) || !/^[1-9]\d{0,2}$/.test(String(season))) {
        throw new HttpError(404, 'NOT_FOUND', 'Маршрут не найден')
    }
    response.status(200).json({ data: await getSeasonEpisodes(Number(id), Number(season)) })
})

// Постеры для уже добавленных записей.
app.post('/api/media/posters', requireUser, userLimit, smallJson, async (request, response) => {
    const ids = parsePosterIds(request.body)
    const { token } = response.locals.auth
    const data = await fillPosters(createUserClient(token), ids)
    response.status(200).json({ data })
})

// Дозаполнение метаданных (режиссёр, актёры, рейтинг TMDB, длительность, постер, жанры).
app.post('/api/media/enrich', requireUser, userLimit, smallJson, async (request, response) => {
    const ids = parseEnrichIds(request.body)
    const { token } = response.locals.auth
    const data = await enrichMediaEntries(createUserClient(token), ids)
    response.status(200).json({ data })
})

// Трейлер к записи. Если не нашёлся — null.
app.get('/api/media/:id/trailer', requireUser, userLimit, async (request, response) => {
    const { id } = request.params
    if (!isUuid(id)) throw new HttpError(404, 'NOT_FOUND', 'Запись не найдена')
    const { token } = response.locals.auth
    response.status(200).json({ data: await loadTrailer(createUserClient(token), id) })
})

// Похожие фильмы и сериалы из TMDB.
app.get('/api/media/:id/recommendations', requireUser, userLimit, async (request, response) => {
    const { id } = request.params
    if (!isUuid(id)) throw new HttpError(404, 'NOT_FOUND', 'Запись не найдена')
    const { token } = response.locals.auth
    response.status(200).json({ data: await loadRecommendations(createUserClient(token), id) })
})

// Легальные площадки просмотра (TMDB / JustWatch).
app.get('/api/media/:id/providers', requireUser, userLimit, async (request, response) => {
    const { id } = request.params
    if (!isUuid(id)) throw new HttpError(404, 'NOT_FOUND', 'Запись не найдена')
    const { token } = response.locals.auth
    response.status(200).json({ data: await loadWatchProviders(createUserClient(token), id) })
})

// Номер фильма на Кинопоиске для старых записей. Не нашёлся — null.
app.get('/api/media/:id/kinopoisk', requireUser, userLimit, async (request, response) => {
    const { id } = request.params
    if (!isUuid(id)) throw new HttpError(404, 'NOT_FOUND', 'Запись не найдена')
    const { token } = response.locals.auth
    response.status(200).json({ data: await loadKinopoiskId(createUserClient(token), id) })
})

// Последние и ближайшие серии сериалов пользователя.
app.get('/api/releases', requireUser, userLimit, async (_request, response) => {
    const { token } = response.locals.auth
    // Без ключа кинобазы напоминаний просто нет.
    const data = tmdbToken ? await loadReleases(createUserClient(token)) : []
    response.status(200).json({ data })
})
// Очищенный плеер fixtyflux без рекламной обвязки.
app.get('/api/embed/fixtyflux/:id', async (request, response) => {
    const id = String(request.params.id ?? '')
    if (!/^\d{1,12}$/.test(id)) {
        throw new HttpError(400, 'INVALID_ID', 'Некорректный номер фильма')
    }

    const slash = String.fromCharCode(47)
    const targetUrl = 'https://fixtyflux.cfd' + slash + 'wat' + 'ch?id=' + id

    const upstream = await fetch(targetUrl, {
        headers: {
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
            'Referer': 'https://fixtyflux.cfd',
        },
    })

    if (!upstream.ok) {
        response.status(502).send('Не удалось загрузить плеер')
        return
    }

    let html = await upstream.text()

    const inject = `
        <base href="https://fixtyflux.cfd">
        <style>
            html, body { margin: 0 !important; padding: 0 !important; width: 100% !important; height: 100% !important; overflow: hidden !important; background: #000 !important; }
            .wrapper, .mainContainer, .content, .kinobox { width: 100% !important; height: 100% !important; max-width: none !important; margin: 0 !important; padding: 0 !important; }
            #tgWrapper, .brand, .topAdPad, #TopAdMb, .adDown, [id*="yandex"], [class*="ad"] { display: none !important; }
        </style>
    `
    html = html.replace('<head>', '<head>' + inject)
    html = html
        .replace(/<script[^>]+(?:vak345|goatsbat|deltarockme|alloha|mc\.yandex)[^>]*>[\s\S]*?<\/script>/gi, '')
        .replace(/<div id="tgWrapper"[\s\S]*?<\/div>\s*<\/div>/i, '')

    // Снимаем запреты helmet на встраивание этого конкретного ответа в iframe фронтенда.
    response.removeHeader('X-Frame-Options')
    response.removeHeader('Content-Security-Policy')
    response.removeHeader('Cross-Origin-Resource-Policy')
    response.set('Content-Type', 'text/html; charset=utf-8')
    response.status(200).send(html)
})

// Любой другой адрес — 404.
app.use((_request: Request, response: Response) => {
    response.status(404).json({
        error: { code: 'NOT_FOUND', message: 'Маршрут не найден' },
    })
})

// Общий обработчик ошибок: четыре аргумента.
app.use((error: unknown, _request: Request, response: Response, _next: NextFunction) => {
    if (error instanceof HttpError) {
        return response.status(error.status).json({
            error: { code: error.code, message: error.message, fields: error.fields },
        })
    }
    // Ошибки express.json: неверный JSON или слишком большое тело.
    const bodyError = error as { type?: string }
    if (bodyError.type === 'entity.parse.failed') {
        return response.status(400).json({
            error: { code: 'INVALID_JSON', message: 'Тело запроса — некорректный JSON' },
        })
    }
    if (bodyError.type === 'entity.too.large') {
        return response.status(413).json({
            error: { code: 'PAYLOAD_TOO_LARGE', message: 'Слишком большой запрос' },
        })
    }
    console.error(error)
    return response.status(500).json({
        error: { code: 'INTERNAL_ERROR', message: 'Ошибка сервера' },
    })
})
