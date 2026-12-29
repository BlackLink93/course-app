import { authErrorText } from '../lib/authErrors'
import { supabase } from '../lib/supabase'
import { removeAllPosters } from './posters'

// Удаляет аккаунт навсегда. Сначала вход с паролем: база согласится удалить
// аккаунт только в первые 5 минут после него.
export async function deleteAccount(userId: string, email: string, password: string): Promise<void> {
    const { data, error: loginError } = await supabase.auth.signInWithPassword({ email, password })
    if (loginError) {
        throw new Error(loginError.code === 'invalid_credentials' ? 'Неверный пароль.' : authErrorText(loginError))
    }
    if (data.user.id !== userId) throw new Error('Это пароль от другого аккаунта.')

    // Файлы база сама не удаляет, поэтому убираем их до аккаунта.
    await removeAllPosters(userId)
    const { error } = await supabase.rpc('delete_my_account')
    if (error) throw new Error('Не удалось удалить аккаунт. Попробуйте ещё раз.')

    // Аккаунта больше нет, осталось забыть сессию и личные данные в этом браузере.
    await supabase.auth.signOut({ scope: 'local' }).catch(() => undefined)
    try {
        for (const key of Object.keys(localStorage)) {
            if (key.startsWith('kinovecher')) localStorage.removeItem(key)
        }
    } catch { /* ignore */ }
}
