import { useState } from 'react'
import { errorText } from '../lib/text'
import { useStore } from '../store/context'
import type { MediaItem } from '../types/media'
import { Icon } from './Icon'

export function FavoriteButton({ item }: { item: MediaItem }) {
    const { update, notify } = useStore()
    const [pending, setPending] = useState(false)

    async function toggle() {
        setPending(true)
        try {
            await update(item.id, { favorite: !item.favorite })
        } catch (error: unknown) {
            notify('error', 'Не получилось', errorText(error, ''))
        } finally {
            setPending(false)
        }
    }

    return (
        <button type="button" className="favorite" aria-pressed={item.favorite} disabled={pending}
            aria-label={item.favorite ? `Убрать «${item.title}» из избранного` : `Добавить «${item.title}» в избранное`}
            onClick={() => void toggle()}>
            <Icon name="heart" size={18} />
        </button>
    )
}
