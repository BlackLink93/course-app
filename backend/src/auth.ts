import { createClient } from '@supabase/supabase-js'
import type { NextFunction, Request, Response } from 'express'
import { publishableKey, supabaseUrl } from './config.js'
import { HttpError } from './validation.js'

// Сервер не хранит сессии пользователей.
export const authOptions = {
    autoRefreshToken: false,
    persistSession: false,
    detectSessionInUrl: false,
}

// Этот клиент нужен только для проверки токена.
const authClient = createClient(supabaseUrl, publishableKey, { auth: authOptions })

// Проверяет, кто прислал запрос. Без верного токена — 401.
export async function requireUser(request: Request, response: Response, next: NextFunction) {
    const header = request.get('authorization')
    if (!header?.startsWith('Bearer ')) {
        throw new HttpError(401, 'UNAUTHORIZED', 'Требуется вход')
    }
    const token = header.slice('Bearer '.length).trim()
    if (!token) {
        throw new HttpError(401, 'UNAUTHORIZED', 'Требуется вход')
    }

    const { data, error } = await authClient.auth.getUser(token)
    if (error || !data.user) {
        throw new HttpError(401, 'UNAUTHORIZED', 'Сессия недействительна')
    }

    response.locals.auth = { token, userId: data.user.id }
    next()
}