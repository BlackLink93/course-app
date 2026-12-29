import { supabase } from '../lib/supabase'

const apiBaseUrl = import.meta.env.VITE_API_BASE_URL

// Ошибка, которую вернул наш сервер: код ответа и текст.
export class ApiError extends Error {
    status: number

    constructor(status: number, message: string) {
        super(message)
        this.status = status
    }
}

// Бесплатный сервер засыпает без запросов. Будим его, как только открыт сайт,
// чтобы к первому сохранению он уже работал. Ответ и ошибка здесь не важны.
export function wakeServer(): void {
    void fetch(`${apiBaseUrl}/api/health`).catch(() => undefined)
}

async function resolveToken(accessToken?: string): Promise<string> {
    if (accessToken) return accessToken
    const { data } = await supabase.auth.getSession()
    const token = data.session?.access_token
    if (!token) throw new ApiError(401, 'Сессия истекла. Выйдите и войдите снова.')
    return token
}

// Общий запрос к нашему серверу. Прикладывает свежий токен пользователя.
export async function apiFetch<T>(
    path: string,
    accessToken?: string,
    init: RequestInit = {},
): Promise<T> {
    const token = await resolveToken(accessToken)
    let response: Response
    try {
        response = await fetch(`${apiBaseUrl}${path}`, {
            ...init,
            headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${token}`,
            },
        })
    } catch {
        throw new Error('Сервер недоступен. Попробуйте ещё раз через минуту.')
    }

    const payload = await response.json().catch(() => null)
    if (response.status === 401) {
        throw new ApiError(401, 'Сессия истекла. Выйдите и войдите снова.')
    }
    if (!response.ok || payload === null) {
        const message = payload?.error?.message ?? `Ошибка сервера: ${response.status}`
        const fields = Object.values(payload?.error?.fields ?? {})
        throw new ApiError(response.status, [message, ...fields].join('. '))
    }
    return payload.data as T
}
