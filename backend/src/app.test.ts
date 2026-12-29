import test, { after, before } from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import type { Server } from 'node:http'
import type { AddressInfo } from 'node:net'

// Вместо Supabase — маленький локальный сервер. Настоящие ключи не нужны.
let supabase: Server
let api: Server
let base = ''
let authStatus = 200

before(async () => {
    supabase = createServer((_request, response) => {
        response.writeHead(authStatus, { 'content-type': 'application/json' })
        response.end(JSON.stringify(authStatus === 200 ? { id: 'user-1', aud: 'authenticated' } : { msg: 'нет' }))
    }).listen(0)
    process.env.SUPABASE_URL = `http://localhost:${(supabase.address() as AddressInfo).port}`
    process.env.SUPABASE_PUBLISHABLE_KEY = 'test'
    process.env.FRONTEND_ORIGIN = 'https://site.example'
    const { app } = await import('./app.js')
    api = app.listen(0)
    base = `http://localhost:${(api.address() as AddressInfo).port}`
})

after(() => {
    api.close()
    supabase.close()
})

const token = { authorization: 'Bearer a.b.c' }

test('защитные заголовки и точный CORS', async () => {
    const response = await fetch(`${base}/api/health`, { headers: { origin: 'https://evil.example' } })
    assert.equal(response.status, 200)
    assert.equal(response.headers.get('x-powered-by'), null)
    assert.equal(response.headers.get('x-content-type-options'), 'nosniff')
    assert.equal(response.headers.get('cache-control'), 'no-store')
    assert.equal(response.headers.get('access-control-allow-origin'), 'https://site.example')
})

test('без токена — 401 на всех личных маршрутах', async () => {
    const routes = [
        ['GET', '/api/summary'],
        ['POST', '/api/media'],
        ['POST', '/api/media/import'],
        ['POST', '/api/media/enrich'],
        ['GET', '/api/media/00000000-0000-0000-0000-000000000001/recommendations'],
        ['GET', '/api/media/00000000-0000-0000-0000-000000000001/providers'],
        ['GET', '/api/v1/stream-video?movie_id=00000000-0000-0000-0000-000000000001'],
    ]
    for (const [method, path] of routes) {
        const response = await fetch(base + path, { method })
        assert.equal(response.status, 401, path)
    }
})

test('неверный токен — 401', async () => {
    authStatus = 403
    assert.equal((await fetch(`${base}/api/summary`, { headers: token })).status, 401)
    authStatus = 200
})

test('stream-video без корректного movie_id — 400', async () => {
    const response = await fetch(`${base}/api/v1/stream-video?movie_id=not-a-uuid`, { headers: token })
    assert.equal(response.status, 400)
    const body = await response.json() as { success: boolean }
    assert.equal(body.success, false)
})

test('частые импорты останавливает ограничение', async () => {
    const codes: number[] = []
    for (let i = 0; i < 6; i += 1) {
        const response = await fetch(`${base}/api/media/import`, {
            method: 'POST', headers: { ...token, 'content-type': 'application/json' }, body: '{}',
        })
        codes.push(response.status)
    }
    assert.deepEqual(codes, [400, 400, 400, 400, 400, 429])
})
