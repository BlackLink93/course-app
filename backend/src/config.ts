// Берёт обязательную настройку. Если её нет, сервер не запустится.
function requireEnv(name: string): string {
    const value = process.env[name]?.trim()
    if (!value) {
        throw new Error(`Не задана переменная ${name} в backend/.env`)
    }
    return value
}

export const supabaseUrl = requireEnv('SUPABASE_URL')
export const publishableKey = requireEnv('SUPABASE_PUBLISHABLE_KEY')
export const frontendOrigin = process.env.FRONTEND_ORIGIN ?? 'http://localhost:5173'
export const port = Number(process.env.PORT ?? 3000)