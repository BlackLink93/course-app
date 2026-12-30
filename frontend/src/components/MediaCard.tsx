import { Link } from 'react-router'
import { getProgress, kindLabels, statusLabels } from '../lib/text'
import type { MediaItem } from '../types/media'
import ExternalLinkButton from './ExternalLinkButton'
import { FavoriteButton } from './FavoriteButton'
import { Poster } from './Poster'

export function MediaCard({ item }: { item: MediaItem }) {
    const progress = item.status === 'watching' ? getProgress(item) : null

    return (
        <article className="media-card">
            <Link to={`/media/${item.id}`} className="media-card-link">
                <Poster item={item} />
                <h3>{item.title}</h3>
            </Link>
            <span className={`badge badge-${item.status}`}>
                {item.status === 'watched' && item.rating ? `★ ${item.rating}` : statusLabels[item.status]}
            </span>
            <FavoriteButton item={item} />
            {progress?.share != null && (
                <div className="progress"><span style={{ width: `${progress.share * 100}%` }} /></div>
            )}
            <p className="meta">
                {progress ? progress.text : `${kindLabels[item.kind]} · ${item.year} · ${item.genreName}`}
            </p>
            {item.sourceId && (
                <ExternalLinkButton
                    sourceId={item.sourceId}
                    targetSite="kinokino.win"
                    buttonClass="btn-kinopoisk-view"
                />
            )}
        </article>
    )
}
