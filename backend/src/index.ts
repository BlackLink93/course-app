import express from 'express'
import type { NextFunction, Request, Response } from 'express'
import cors from 'cors'
import { calculateMediaSummary } from './summary.js'
import { HttpError, parseSummaryBody } from './validation.js'

const app = express()
const port = Number(process.env.PORT ?? 3000)
const frontendOrigin = process.env.FRONTEND_ORIGIN ?? 'http://localhost:5173'

app.use(cors({
    origin: frontendOrigin,
    methods: ['GET', 'POST'],
    allowedHeaders: ['Content-Type'],
}))
app.use(express.json({ limit: '100kb' }))

// Сервер работает.
app.get('/api/health', (_request, response) => {
    response.status(200).json({ status: 'ok' })
})

// Сводка по присланным записям.
app.post('/api/summary/:kind', (request, response) => {
    if (request.params.kind !== 'media') {
        throw new HttpError(404, 'NOT_FOUND', 'Вид сводки не найден')
    }
    const items = parseSummaryBody(request.body)
    const data = calculateMediaSummary(items)
    response.status(200).json({ data })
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
            error: { code: error.code, message: error.message },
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

app.listen(port, () => console.log(`API: http://localhost:${port}`))