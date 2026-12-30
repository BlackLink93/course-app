import { useNavigate, useParams } from 'react-router'
import { MediaForm } from '../components/MediaForm'
import type { PosterChange } from '../components/MediaForm'
import { errorText } from '../lib/text'
import { useStore } from '../store/context'
import type { MediaDraft } from '../types/media'
import { MissingMedia } from './MissingMedia'

export function EditMediaPage() {
    const { id } = useParams()
    const { items, update, setPoster, notify } = useStore()
    const navigate = useNavigate()
    const item = items.find((media) => media.id === id)

    // Чужая запись скрыта RLS и выглядит так же, как несуществующая.
    if (!item) return <MissingMedia />

    const {
        title, originalTitle, description, kind, status, year, rating, genre, extraGenres,
        favorite, note, watchedOn, runtime, position, season, episode, seasonEpisodes,
        watchUrl, streamUrl, sourceId, tmdbPoster, tmdbId, tmdbRating, director, cast, rewatchCount,
    } = item

    async function handleSave(draft: MediaDraft, poster: PosterChange) {
        if (!item) return
        const saved = await update(item.id, draft)
        if (poster !== undefined) {
            try {
                await setPoster(saved, poster)
            } catch (error: unknown) {
                notify('error', 'Постер не сохранился', errorText(error, ''))
            }
        }
        notify('success', 'Сохранено')
        navigate(`/media/${saved.id}`, { replace: true })
    }

    return (
        <section className="container section">
            <h1>Редактирование</h1>
            <MediaForm key={item.id} item={item}
                initialValues={{
                    title, originalTitle, description, kind, status, year, rating, genre, extraGenres,
                    favorite, note, watchedOn, runtime, position, season, episode, seasonEpisodes,
                    watchUrl, streamUrl, sourceId, tmdbPoster, tmdbId, tmdbRating, director, cast, rewatchCount,
                }}
                onSave={handleSave} onCancel={() => navigate(-1)} />
        </section>
    )
}
