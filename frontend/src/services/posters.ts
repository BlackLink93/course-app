import { supabase } from '../lib/supabase'

const bucket = 'posters'
const width = 600
const height = 900
const maxSourceBytes = 20 * 1024 * 1024
const linkSeconds = 6 * 60 * 60

function toBlob(canvas: HTMLCanvasElement, type: string): Promise<Blob | null> {
    return new Promise((resolve) => canvas.toBlob(resolve, type, 0.85))
}

// Готовит картинку прямо в браузере: обрезает до 2:3 и сжимает.
// Перерисовка заодно убирает скрытые данные файла (место съёмки, камеру).
export async function preparePoster(file: Blob): Promise<Blob> {
    if (!file.type.startsWith('image/') || file.type === 'image/svg+xml') {
        throw new Error('Нужна картинка: JPG, PNG или WebP.')
    }
    if (file.size > maxSourceBytes) throw new Error('Картинка больше 20 МБ.')

    let image: ImageBitmap
    try {
        image = await createImageBitmap(file)
    } catch {
        throw new Error('Не получилось открыть эту картинку.')
    }
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const context = canvas.getContext('2d')
    if (!context) throw new Error('Браузер не смог обработать картинку.')

    const scale = Math.max(width / image.width, height / image.height)
    const w = image.width * scale
    const h = image.height * scale
    context.fillStyle = '#2a1a20'
    context.fillRect(0, 0, width, height)
    context.drawImage(image, (width - w) / 2, (height - h) / 2, w, h)
    image.close()

    // Safari не умеет сохранять WebP и молча возвращает PNG: тогда берём JPEG.
    const webp = await toBlob(canvas, 'image/webp')
    const result = webp?.type === 'image/webp' ? webp : await toBlob(canvas, 'image/jpeg')
    if (!result) throw new Error('Браузер не смог сжать картинку.')
    return result
}

// Кладёт файл в папку пользователя. Чужую папку закрывают правила хранилища.
export async function uploadPoster(userId: string, poster: Blob): Promise<string> {
    const extension = poster.type === 'image/webp' ? 'webp' : 'jpg'
    const path = `${userId}/${crypto.randomUUID()}.${extension}`
    const { error } = await supabase.storage.from(bucket)
        .upload(path, poster, { contentType: poster.type })
    if (error) throw new Error('Не удалось загрузить постер.')
    return path
}

// Лишний файл никому не виден, поэтому неудачное удаление работе не мешает.
export async function removePoster(path: string): Promise<void> {
    await supabase.storage.from(bucket).remove([path]).catch(() => undefined)
}

// Удаляет все файлы пользователя, даже если запись о них потерялась.
export async function removeAllPosters(userId: string): Promise<void> {
    for (;;) {
        const { data, error } = await supabase.storage.from(bucket).list(userId, { limit: 100 })
        if (error) throw new Error('Не удалось удалить постеры. Попробуйте ещё раз.')
        if (data.length === 0) return
        const { data: removed, error: removeError } = await supabase.storage.from(bucket)
            .remove(data.map((file) => `${userId}/${file.name}`))
        if (removeError || removed.length === 0) throw new Error('Не удалось удалить постеры. Попробуйте ещё раз.')
    }
}

// Хранилище закрытое: картинка открывается только по временной ссылке.
export async function getPosterLinks(paths: string[]): Promise<Record<string, string>> {
    const links: Record<string, string> = {}
    for (let from = 0; from < paths.length; from += 100) {
        const { data } = await supabase.storage.from(bucket)
            .createSignedUrls(paths.slice(from, from + 100), linkSeconds)
        for (const item of data ?? []) {
            if (item.path && item.signedUrl) links[item.path] = item.signedUrl
        }
    }
    return links
}
