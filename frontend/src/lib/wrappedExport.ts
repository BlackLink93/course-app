import { formatMinutes, plural } from './text'
import type { MediaStats } from '../services/stats'

function roundedRect(
    ctx: CanvasRenderingContext2D,
    x: number, y: number, w: number, h: number, r: number,
) {
    ctx.beginPath()
    ctx.moveTo(x + r, y)
    ctx.arcTo(x + w, y, x + w, y + h, r)
    ctx.arcTo(x + w, y + h, x, y + h, r)
    ctx.arcTo(x, y + h, x, y, r)
    ctx.arcTo(x, y, x + w, y, r)
    ctx.closePath()
}

function fitText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string {
    if (ctx.measureText(text).width <= maxWidth) return text
    let trimmed = text
    while (trimmed.length > 1 && ctx.measureText(`${trimmed}…`).width > maxWidth) {
        trimmed = trimmed.slice(0, -1)
    }
    return `${trimmed}…`
}

// Рисует карточку «Итоги КиноВечера» 1080×1350 прямо в браузере и скачивает PNG.
export function downloadWrappedImage(data: MediaStats, year: number | null): void {
    const W = 1080
    const H = 1350
    const canvas = document.createElement('canvas')
    canvas.width = W
    canvas.height = H
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    // Фон кинозала.
    const bg = ctx.createLinearGradient(0, 0, 0, H)
    bg.addColorStop(0, '#2a1a20')
    bg.addColorStop(0.55, '#1b0f14')
    bg.addColorStop(1, '#12080c')
    ctx.fillStyle = bg
    ctx.fillRect(0, 0, W, H)

    // Луч проектора сверху.
    const beam = ctx.createLinearGradient(0, 0, 0, 620)
    beam.addColorStop(0, 'rgba(255, 217, 168, 0.24)')
    beam.addColorStop(1, 'rgba(255, 217, 168, 0)')
    ctx.fillStyle = beam
    ctx.beginPath()
    ctx.moveTo(460, 0)
    ctx.lineTo(620, 0)
    ctx.lineTo(1040, 640)
    ctx.lineTo(40, 640)
    ctx.closePath()
    ctx.fill()

    // Тонкие полосы занавеса по бокам.
    ctx.fillStyle = '#650000'
    ctx.fillRect(0, 0, 26, H)
    ctx.fillRect(W - 26, 0, 26, H)

    const font = 'Inter, system-ui, -apple-system, sans-serif'

    // Бренд и заголовок.
    ctx.fillStyle = '#f5a9b5'
    ctx.font = `800 34px ${font}`
    ctx.fillText('КиноВечер', 88, 122)

    ctx.fillStyle = '#ffffff'
    ctx.font = `800 72px ${font}`
    const heading = year ? `Мои итоги ${year}` : 'Мой кинодневник'
    ctx.fillText(heading, 88, 224)

    ctx.fillStyle = '#cdbfc4'
    ctx.font = `500 28px ${font}`
    ctx.fillText('Личный каталог фильмов и сериалов', 88, 274)

    // 4 карточки с цифрами.
    const cards = [
        { value: String(data.watched), label: year ? `просмотрено за ${year} год` : `просмотрено из ${data.total}` },
        { value: data.averageRating?.toLocaleString('ru-RU') ?? '—', label: 'средняя оценка' },
        {
            value: data.totalMinutes > 0 ? formatMinutes(data.totalMinutes) : '—',
            label: data.seriesEpisodes > 0
                ? `у экрана (${plural(data.seriesEpisodes, 'серия', 'серии', 'серий')})`
                : 'у экрана',
        },
        { value: String(data.favorites), label: 'в избранном' },
    ]

    cards.forEach((card, idx) => {
        const col = idx % 2
        const row = Math.floor(idx / 2)
        const x = 88 + col * 468
        const y = 336 + row * 196
        roundedRect(ctx, x, y, 436, 168, 20)
        ctx.fillStyle = 'rgba(255, 255, 255, 0.06)'
        ctx.fill()
        ctx.strokeStyle = 'rgba(255, 217, 168, 0.2)'
        ctx.lineWidth = 2
        ctx.stroke()

        ctx.fillStyle = '#ffd9a8'
        ctx.font = `800 58px ${font}`
        ctx.fillText(fitText(ctx, card.value, 380), x + 28, y + 84)

        ctx.fillStyle = '#cdbfc4'
        ctx.font = `500 24px ${font}`
        ctx.fillText(fitText(ctx, card.label, 380), x + 28, y + 132)
    })

    // Любимый жанр.
    const topGenre = data.genres[0]
    if (topGenre) {
        roundedRect(ctx, 88, 756, 904, 128, 20)
        ctx.fillStyle = '#650000'
        ctx.fill()

        ctx.fillStyle = '#f3dde3'
        ctx.font = `600 24px ${font}`
        ctx.fillText('ЛЮБИМЫЙ ЖАНР', 120, 804)

        ctx.fillStyle = '#ffffff'
        ctx.font = `800 42px ${font}`
        const genreLine = `${topGenre.name} · ${plural(topGenre.watched, 'просмотр', 'просмотра', 'просмотров')}`
        ctx.fillText(fitText(ctx, genreLine, 840), 120, 858)
    }

    // Топ-3 по оценке.
    ctx.fillStyle = '#ffffff'
    ctx.font = `700 32px ${font}`
    ctx.fillText('Лучшее по моей версии', 88, 956)

    const top3 = data.best.slice(0, 3)
    if (top3.length === 0) {
        ctx.fillStyle = '#cdbfc4'
        ctx.font = `500 26px ${font}`
        ctx.fillText('Оценки появятся после первых просмотров.', 88, 1018)
    } else {
        top3.forEach((entry, idx) => {
            const y = 990 + idx * 82
            roundedRect(ctx, 88, y, 904, 66, 14)
            ctx.fillStyle = 'rgba(255, 255, 255, 0.05)'
            ctx.fill()

            ctx.fillStyle = '#c01f33'
            ctx.font = `800 28px ${font}`
            ctx.fillText(`#${idx + 1}`, 114, y + 43)

            ctx.fillStyle = '#ffffff'
            ctx.font = `600 28px ${font}`
            ctx.fillText(fitText(ctx, entry.title, 690), 178, y + 43)

            ctx.fillStyle = '#ffd9a8'
            ctx.font = `800 32px ${font}`
            ctx.textAlign = 'right'
            ctx.fillText(`★ ${entry.rating}`, 964, y + 44)
            ctx.textAlign = 'left'
        })
    }

    // Подвал.
    ctx.fillStyle = '#8f7d84'
    ctx.font = `500 22px ${font}`
    ctx.fillText('course-app-catalog.onrender.com', 88, 1290)

    const link = document.createElement('a')
    link.download = `kinovecher-itogi-${year ?? 'all'}.png`
    link.href = canvas.toDataURL('image/png')
    link.click()
}
