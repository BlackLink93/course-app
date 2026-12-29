import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { Navigate, useLocation, useNavigate, useSearchParams } from 'react-router'
import { Icon } from '../components/Icon'
import { PosterArt } from '../components/PosterArt'
import type { AuthState } from '../hooks/useAuth'
import { authErrorText, minPasswordLength } from '../lib/authErrors'
import { supabase } from '../lib/supabase'
import { wakeServer } from '../services/api'

type AuthMode = 'signIn' | 'signUp' | 'reset'
type ErrorField = 'email' | 'password' | 'confirm' | 'form'

const texts: Record<AuthMode, { title: string; button: string }> = {
    signIn: { title: 'Вход', button: 'Войти' },
    signUp: { title: 'Регистрация', button: 'Создать аккаунт' },
    reset: { title: 'Забыли пароль?', button: 'Отправить письмо' },
}

const showcase = ['sci-fi', 'romance', 'detective', 'adventure', 'animation', 'horror']
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

function parseMode(param: string | null): AuthMode {
    if (param === 'signup') return 'signUp'
    if (param === 'reset') return 'reset'
    return 'signIn'
}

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

type AuthPageProps = {
    auth: AuthState
    demo: boolean
    onEnterDemo: () => void
}

export function AuthPage({ auth, demo, onEnterDemo }: AuthPageProps) {
    const location = useLocation()
    const navigate = useNavigate()
    const [params, setParams] = useSearchParams()
    const mode = parseMode(params.get('mode'))

    const [email, setEmail] = useState('')
    const [password, setPassword] = useState('')
    const [confirm, setConfirm] = useState('')
    const [showPassword, setShowPassword] = useState(false)
    const [pending, setPending] = useState(false)
    const [error, setError] = useState('')
    const [errorField, setErrorField] = useState<ErrorField | null>(null)
    const [message, setMessage] = useState(() =>
        params.has('deleted') ? 'Аккаунт и все его данные удалены.' : '')

    // Будим бесплатный сервер Render заранее, пока пользователь вводит данные.
    useEffect(wakeServer, [])

    if (auth.status === 'authenticated' || demo) {
        return <Navigate to={getReturnPath(location.state)} replace />
    }

    function switchMode(next: AuthMode) {
        const nextParams = new URLSearchParams(params)
        if (next === 'signIn') nextParams.delete('mode')
        else nextParams.set('mode', next === 'signUp' ? 'signup' : 'reset')
        setParams(nextParams)
        setError('')
        setErrorField(null)
        setMessage('')
        setConfirm('')
    }

    function fail(field: ErrorField, text: string) {
        setErrorField(field)
        setError(text)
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
                setConfirm('')
                switchMode('signIn')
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
        if (address === '') return fail('email', 'Укажите email.')
        if (!emailPattern.test(address)) return fail('email', 'Проверьте формат email.')
        if (mode !== 'reset' && password === '') return fail('password', 'Укажите пароль.')
        if (mode === 'signUp' && password.length < minPasswordLength) {
            return fail('password', `Пароль должен быть не короче ${minPasswordLength} символов.`)
        }
        if (mode === 'signUp' && password !== confirm) {
            return fail('confirm', 'Пароли не совпадают.')
        }

        setPending(true)
        setError('')
        setErrorField(null)
        setMessage('')
        try {
            await send(address)
        } catch (error: unknown) {
            // Email не очищаем, чтобы пользователь мог исправить только пароль.
            fail('form', authErrorText(error as Parameters<typeof authErrorText>[0]))
        } finally {
            setPending(false)
        }
    }

    function openDemo() {
        onEnterDemo()
        navigate('/', { replace: true })
    }

    const errorId = error ? 'auth-error' : undefined

    return (
        <div className="auth">
            <div className="auth-wall" aria-hidden="true">
                <div className="auth-posters">
                    {showcase.map((genre) => <div key={genre} className="poster"><PosterArt title="" genre={genre} /></div>)}
                </div>
                <p>Все фильмы вечера в одном месте</p>
            </div>
            <main className="auth-form">
                <p className="logo">КиноВечер</p>
                <h1>{texts[mode].title}</h1>
                {mode === 'reset' && (
                    <p className="hint">
                        Укажите email, на который зарегистрирован аккаунт — мы отправим ссылку для смены пароля.
                    </p>
                )}
                {message && <p role="status" className="notice">{message}</p>}
                <form onSubmit={(event) => void handleSubmit(event)} noValidate>
                    <label className="field">Email
                        <input type="email" required autoComplete="email" value={email}
                            aria-invalid={errorField === 'email' ? true : undefined}
                            aria-describedby={errorField === 'email' ? errorId : undefined}
                            onChange={(event) => setEmail(event.target.value)} />
                    </label>
                    {mode !== 'reset' && (
                        <label className="field">Пароль
                            <div className="password-wrap">
                                <input type={showPassword ? 'text' : 'password'} required value={password}
                                    autoComplete={mode === 'signIn' ? 'current-password' : 'new-password'}
                                    aria-invalid={errorField === 'password' ? true : undefined}
                                    aria-describedby={errorField === 'password' ? errorId : mode === 'signUp' ? 'password-hint' : undefined}
                                    onChange={(event) => setPassword(event.target.value)} />
                                <button type="button" className="password-toggle"
                                    aria-label={showPassword ? 'Скрыть пароль' : 'Показать пароль'}
                                    onClick={() => setShowPassword((value) => !value)}>
                                    <Icon name={showPassword ? 'eyeOff' : 'eye'} size={18} />
                                </button>
                            </div>
                            {mode === 'signUp' && (
                                <span id="password-hint" className="hint">Не короче {minPasswordLength} символов</span>
                            )}
                        </label>
                    )}
                    {mode === 'signUp' && (
                        <label className="field">Повторите пароль
                            <input type={showPassword ? 'text' : 'password'} required value={confirm}
                                autoComplete="new-password"
                                aria-invalid={errorField === 'confirm' ? true : undefined}
                                aria-describedby={errorField === 'confirm' ? errorId : undefined}
                                onChange={(event) => setConfirm(event.target.value)} />
                        </label>
                    )}
                    {error && <p id="auth-error" role="alert" className="field-error">{error}</p>}
                    <button type="submit" className="button" disabled={pending}>
                        {pending ? 'Подождите…' : texts[mode].button}
                    </button>
                </form>
                <div className="auth-links">
                    {mode !== 'signIn' && <button type="button" className="link" onClick={() => switchMode('signIn')}>Войти</button>}
                    {mode !== 'signUp' && <button type="button" className="link" onClick={() => switchMode('signUp')}>Создать аккаунт</button>}
                    {mode === 'signIn' && <button type="button" className="link" onClick={() => switchMode('reset')}>Забыли пароль?</button>}
                </div>
                <div className="auth-demo">
                    <button type="button" className="button button-outline" onClick={openDemo}>
                        <Icon name="sparkles" size={18} /> Посмотреть демо без входа
                    </button>
                    <p className="hint">Готовый каталог с фильмами, подборками и статистикой прямо в браузере.</p>
                </div>
            </main>
        </div>
    )
}
