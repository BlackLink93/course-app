import { useNavigate } from 'react-router'
import { MediaForm } from '../components/MediaForm'
import type { PosterChange } from '../components/MediaForm'
import { useStore } from '../store/context'
import type { MediaDraft } from '../types/media'

const emptyMedia: MediaDraft = {
    title: '',
    originalTitle: '',
    description: '',
    kind: 'movie',
    status: 'planned',
    year: new Date().getFullYear(),
    rating: null,
    genre: '',
    extraGenres: [],
    favorite: false,
    note: '',
    watchedOn: null,
    runtime: null,
    position: null,
    season: null,
    episode: null,
    seasonEpisodes: null,
    watchUrl: null,
    tmdbPoster: null,
    tmdbId: null,
    tmdbRating: null,
    director: '',
    cast: '',
    rewatchCount: 0,
}

export function NewMediaPage() {
    const { create, notify } = useStore()
    const navigate = useNavigate()

    // Ошибку создания перехватит форма и покажет рядом с кнопкой,
    // а введённые значения останутся на месте.
    async function handleSave(draft: MediaDraft, poster: PosterChange) {
        const item = await create(draft, poster ?? null)
        notify('success', 'Добавлено в каталог', `«${item.title}»`)
        navigate(`/media/${item.id}`, { replace: true })
    }

    return (
        <section className="container section">
            <h1>Новая запись</h1>
            <MediaForm initialValues={emptyMedia} onSave={handleSave} onCancel={() => navigate(-1)} />
        </section>
    )
}
