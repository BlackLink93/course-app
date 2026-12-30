import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv } from 'vite'
import type { Plugin } from 'vite'

// Правила безопасности страницы (CSP). Браузер разрешит сайту обмениваться данными
// только с нашим сервером и нашей базой, а картинки брать ещё из TMDB.
// Чужие окна — только плееры известных видеосервисов, скрипты — только наши.
// media-src https: нужен для прямых ссылок на видео: так загружается только картинка и звук.
// Локальные видеофайлы и субтитры проигрываются в браузере через blob: и никуда не загружаются.
function contentSecurityPolicy(env: Record<string, string>): Plugin {
    return {
        name: 'content-security-policy',
        apply: 'build',
        transformIndexHtml() {
            const supabase = new URL(env.VITE_SUPABASE_URL).origin
            const api = new URL(env.VITE_API_BASE_URL).origin
            const policy = [
                "default-src 'none'",
                "script-src 'self'",
                "worker-src 'self'",
                "style-src 'self'",
                "font-src 'self'",
                `img-src 'self' blob: ${supabase} https://image.tmdb.org`,
                "media-src 'self' blob: https:",
                `connect-src 'self' ${supabase} ${api}`,
                [
                    'frame-src https://www.youtube-nocookie.com https://rutube.ru https://vkvideo.ru',
                    'https://ok.ru https://player.vimeo.com https://www.dailymotion.com',
                ].join(' '),
                "manifest-src 'self'",
                "base-uri 'none'",
                "form-action 'none'",
            ].join('; ')
            return [{
                tag: 'meta',
                attrs: { 'http-equiv': 'Content-Security-Policy', content: policy },
                injectTo: 'head-prepend',
            }]
        },
    }
}

// https://vite.dev/config/
export default defineConfig(({ mode }) => ({
    plugins: [react(), contentSecurityPolicy(loadEnv(mode, process.cwd(), 'VITE_'))],
    build: {
        // Мелкие файлы не встраиваем в код: их запретило бы правило выше.
        assetsInlineLimit: 0,
        rolldownOptions: {
            output: {
                codeSplitting: {
                    groups: [
                        { name: 'supabase', test: /node_modules[\\/]@supabase/ },
                        { name: 'router', test: /node_modules[\\/]react-router/ },
                    ],
                },
            },
        },
    },
}))
