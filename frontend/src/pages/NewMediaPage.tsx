import { useNavigate } from 'react-router'
import { MediaForm } from '../components/MediaForm'
import type { PosterChange } from '../components/MediaForm'
import { emptyMedia } from '../lib/emptyMedia'
import { useStore } from '../store/context'
import type { MediaDraft } from '../types/media'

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
