import { Router } from 'express'
import { createUserClient, loadMediaStream } from '../database.js'
import { isUuid } from '../validation.js'

export const movieStreamRouter = Router()

// GET /api/v1/stream-video?movie_id=<uuid>
// Запрашивает потоковый URL (HLS .m3u8 / MP4) для записи текущего пользователя из Supabase под RLS.
movieStreamRouter.get('/stream-video', async (request, response) => {
    const movieId = request.query.movie_id
    if (!isUuid(movieId)) {
        return response.status(400).json({
            success: false,
            message: 'Требуется корректный movie_id.',
        })
    }

    const { token } = response.locals.auth
    const playback = await loadMediaStream(createUserClient(token), movieId)
    if (!playback) {
        return response.status(404).json({
            success: false,
            message: 'Видео не найдено или URL потока отсутствует.',
        })
    }

    return response.status(200).json({
        success: true,
        video_playback: playback,
    })
})
