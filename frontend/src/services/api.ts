const apiBaseUrl = import.meta.env.VITE_API_BASE_URL

// Ошибка, которую вернул наш сервер: код ответа и текст.
export class ApiError extends Error {
    status: number

    constructor(status: number, message: string) {
        super(message)
        this.status = status
    }
}

// Общий запрос к нашему серверу. Прикладывает токен пользователя.
export async function apiFetch<T>(
    path: string,
    accessToken: string,
    init: RequestInit = {},
): Promise<T> {
    let response: Response
    try {
        response = await fetch(`${apiBaseUrl}${path}`, {
            ...init,
            headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${accessToken}`,
            },
        })
    } catch {
        throw new Error('Сервер недоступен. Попробуйте позже.')
    }

    const payload = await response.json().catch(() => null)
    if (response.status === 401) {
        throw new ApiError(401, 'Сессия истекла. Выйдите и войдите снова.')
    }
    if (!response.ok) {
        const message = payload?.error?.message ?? `Ошибка сервера: ${response.status}`
        const fields = Object.entries(payload?.error?.fields ?? {})
            .map(([name, text]) => `${name}: ${text}`)
        throw new ApiError(response.status, [message, ...fields].join('. '))
    }
    return payload.data as T
}