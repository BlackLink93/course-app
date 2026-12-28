import express from 'express'
import type { NextFunction, Request, Response } from 'express'
import cors from 'cors'
import { requireUser } from './auth.js'
import { frontendOrigin, host, port } from './config.js'
import { createUserClient, insertMedia, loadMediaForSummary } from './database.js'
import { calculateMediaSummary } from './summary.js'
import { HttpError, parseCreateMedia, parseSummaryKind } from './validation.js'

const app = express()


app.use(cors({
    origin: frontendOrigin,
    methods: ['GET', 'POST'],
    allowedHeaders: ['Content-Type', 'Authorization'],
}))
app.use(express.json({ limit: '100kb' }))

// Сервер работает.
app.get('/api/health', (_request, response) => {
    response.status(200).json({ status: 'ok' })
})


// Сводка по базе: сервер сам читает записи пользователя.
app.get('/api/summary', requireUser, async (request, response) => {
    const kind = parseSummaryKind(request.query.kind)
    const { token } = response.locals.auth
    const supabase = createUserClient(token)
    const items = await loadMediaForSummary(supabase, kind)
    const data = calculateMediaSummary(items)
    response.status(200).json({ data })
})

// Создание записи. 201 — «создано».
app.post('/api/media', requireUser, async (request, response) => {
    const input = parseCreateMedia(request.body)
    const { token, userId } = response.locals.auth
    const supabase = createUserClient(token)
    const data = await insertMedia(supabase, userId, input)
    response.status(201).json({ data })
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
            error: { code: 'PAYLOAD_TOO_LARGE', message: 'Тело запроса больше 100 КБ' },
        })
    }
    console.error(error)
    return response.status(500).json({
        error: { code: 'INTERNAL_ERROR', message: 'Ошибка сервера' },
    })
})

app.listen(port, host, () => console.log(`API: ${host}:${port}`))