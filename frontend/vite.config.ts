import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv } from 'vite'
import type { Plugin } from 'vite'

// Правила безопасности страницы (CSP).
// worker-src/media-src/connect-src разрешают воспроизведение HLS (.m3u8) через Video.js и локальных файлов через blob:.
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
                "worker-src 'self' blob:",
                "style-src 'self' 'unsafe-inline'",
                "font-src 'self' data:",
                `img-src 'self' blob: ${supabase} https://image.tmdb.org`,
                "media-src 'self' blob: https:",
                `connect-src 'self' ${supabase} ${api} https:`,
                'frame-src https://www.youtube-nocookie.com',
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
                        { name: 'videojs', test: /node_modules[\\/](video\.js|@videojs)/ },
                    ],
                },
            },
        },
    },
}))
