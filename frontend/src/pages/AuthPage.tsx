import { useState } from 'react'
import type { FormEvent } from 'react'
import { Navigate, useLocation } from 'react-router'
import { PosterArt } from '../components/PosterArt'
import type { AuthState } from '../hooks/useAuth'
import { authErrorText, minPasswordLength } from '../lib/authErrors'
import { supabase } from '../lib/supabase'

type AuthMode = 'signIn' | 'signUp' | 'reset'

const texts: Record<AuthMode, { title: string; button: string }> = {
    signIn: { title: 'Вход', button: 'Войти' },
    signUp: { title: 'Регистрация', button: 'Создать аккаунт' },
    reset: { title: 'Забыли пароль?', button: 'Отправить письмо' },
}

const showcase = ['sci-fi', 'romance', 'detective', 'adventure', 'animation', 'horror']

// Адрес, с которого пользователя перенаправили на вход (его передаёт RequireAuth).
// Принимаем только страницы своего сайта: «//чужой-сайт» не пройдёт.
function getReturnPath(state: unknown): string {
    if (typeof state === 'object' && state !== null && 'from' in state &&
        typeof state.from === 'string' && /^\/(?![/\\])/.test(state.from) &&
        state.from !== '/auth') {
        return state.from
    }
    return '/'
}

export function AuthPage({ auth }: { auth: AuthState }) {
    const location = useLocation()
    const [mode, setMode] = useState<AuthMode>('signIn')
    const [email, setEmail] = useState('')
    const [password, setPassword] = useState('')
    const [pending, setPending] = useState(false)
    const [error, setError] = useState('')
    const [message, setMessage] = useState('')

    if (auth.status === 'authenticated') {
        return <Navigate to={getReturnPath(location.state)} replace />
    }

    function switchMode(next: AuthMode) {
        setMode(next)
        setError('')
        setMessage('')
    }

    async function send(address: string) {
        if (mode === 'signIn') {
            const { error } = await supabase.auth.signInWithPassword({ email: address, password })
            if (error) throw error
            return
        }
        if (mode === 'signUp') {
            const { data, error } = await supabase.auth.signUp({
                email: address, password,
                options: { emailRedirectTo: window.location.origin },
            })
            if (error) throw error
            if (!data.session) {
                // Подтверждение email включено: сессии ещё нет.
                setPassword('')
                setMode('signIn')
                setMessage('Проверьте почту и откройте ссылку из письма. Потом войдите здесь.')
            }
            return
        }
        const { error } = await supabase.auth.resetPasswordForEmail(address, {
            redirectTo: `${window.location.origin}/settings?reset=1`,
        })
        if (error) throw error
        // Не говорим, есть ли такой аккаунт: иначе это сможет проверить посторонний.
        setMessage('Если такой аккаунт есть, на почту придёт ссылка для смены пароля.')
    }

    async function handleSubmit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault()
        if (pending) return
        const address = email.trim()
        if (address === '') return setError('Укажите email.')
        if (mode !== 'reset' && password === '') return setError('Укажите пароль.')
        if (mode === 'signUp' && password.length < minPasswordLength) {
            return setError(`Пароль должен быть не короче ${minPasswordLength} символов.`)
        }

        setPending(true)
        setError('')
        setMessage('')
        try {
            await send(address)
        } catch (error: unknown) {
            // Email не очищаем, чтобы пользователь мог исправить только пароль.
            setError(authErrorText(error as Parameters<typeof authErrorText>[0]))
        } finally {
            setPending(false)
        }
    }

    return (
        <div className="auth">
            <div className="auth-wall" aria-hidden="true">
                <div className="auth-posters">
                    {showcase.map((genre) => <div key={genre} className="poster"><PosterArt title="" genre={genre} /></div>)}
                </div>
                <p>Все фильмы вечера в одном месте</p>
            </div>
            <section className="auth-form">
                <p className="logo">КиноВечер</p>
                <h1>{texts[mode].title}</h1>
                {message && <p role="status" className="notice">{message}</p>}
                <form onSubmit={(event) => void handleSubmit(event)} noValidate>
                    <label className="field">Email
                        <input type="email" autoComplete="email" value={email}
                            onChange={(event) => setEmail(event.target.value)} />
                    </label>
                    {mode !== 'reset' && (
                        <label className="field">Пароль
                            <input type="password" value={password}
                                autoComplete={mode === 'signIn' ? 'current-password' : 'new-password'}
                                onChange={(event) => setPassword(event.target.value)} />
                        </label>
                    )}
                    {error && <p role="alert" className="field-error">{error}</p>}
                    <button type="submit" className="button" disabled={pending}>
                        {pending ? 'Подождите…' : texts[mode].button}
                    </button>
                </form>
                <div className="auth-links">
                    {mode !== 'signIn' && <button type="button" className="link" onClick={() => switchMode('signIn')}>Войти</button>}
                    {mode !== 'signUp' && <button type="button" className="link" onClick={() => switchMode('signUp')}>Создать аккаунт</button>}
                    {mode === 'signIn' && <button type="button" className="link" onClick={() => switchMode('reset')}>Забыли пароль?</button>}
                </div>
            </section>
        </div>
    )
}
