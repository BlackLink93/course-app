import { useState } from 'react'
import { tmdbImage } from '../services/catalog'
import { useStore } from '../store/context'
import type { MediaItem } from '../types/media'
import { PosterArt } from './PosterArt'

type PosterProps = { item: Pick<MediaItem, 'title' | 'genre' | 'posterPath' | 'tmdbPoster'>; eager?: boolean }

// Своя картинка, потом постер из TMDB, а если нет ни того ни другого — нарисованный.
export function Poster({ item, eager = false }: PosterProps) {
    const { posterLinks } = useStore()
    const [failedLink, setFailedLink] = useState('')
    const link = item.posterPath ? posterLinks[item.posterPath]
        : item.tmdbPoster ? tmdbImage(item.tmdbPoster, 'w500') : undefined

    return (
        <div className="poster">
            {link && link !== failedLink
                ? <img src={link} alt="" loading={eager ? 'eager' : 'lazy'} decoding="async"
                    onError={() => setFailedLink(link)} />
                : <PosterArt title={item.title} genre={item.genre} />}
        </div>
    )
}
