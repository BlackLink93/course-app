import type { AuthError } from '@supabase/supabase-js'

// Правило проекта: пароль не короче 8 символов.
export const minPasswordLength = 8

// Понятный текст вместо технического ответа Supabase.
const messages: Record<string, string> = {
    invalid_credentials: 'Неверный email или пароль.',
    email_not_confirmed: 'Сначала подтвердите email: откройте ссылку из письма.',
    email_address_invalid: 'Проверьте email.',
    validation_failed: 'Проверьте email и пароль.',
    user_already_exists: 'Такой аккаунт уже есть. Войдите.',
    weak_password: 'Пароль слишком простой. Придумайте сложнее.',
    same_password: 'Новый пароль совпадает со старым.',
    signup_disabled: 'Регистрация закрыта.',
    over_email_send_rate_limit: 'Писем отправлено слишком много. Попробуйте через час.',
    over_request_rate_limit: 'Слишком много попыток. Подождите несколько минут.',
    email_address_not_authorized: 'На этот адрес письмо отправить нельзя.',
    reauthentication_needed: 'Для смены пароля выйдите и войдите снова.',
}

export function authErrorText(error: AuthError): string {
    return messages[error.code ?? ''] ?? 'Не получилось. Проверьте интернет и попробуйте ещё раз.'
}
