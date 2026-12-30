import React from 'react'

export interface ExternalLinkButtonProps {
    sourceId: string
    targetSite: string
    buttonClass?: string
}

const ExternalLinkButton: React.FC<ExternalLinkButtonProps> = ({
    sourceId,
    targetSite,
    buttonClass = 'btn-kinopoisk-view',
}) => {
    const cleanId = sourceId.trim()
    if (!cleanId) return null

    // Формирование ссылки: https://kinopoisk.ru/film/ID_ФИЛЬМА
    const href = `https://${targetSite}.ru/film/${encodeURIComponent(cleanId)}`

    return (
        <a
            href={href}
            target="_blank"
            rel="noopener noreferrer"
            className={`button btn ${buttonClass}`}
        >
            🔗 Смотреть на {targetSite}.ru
        </a>
    )
}

export default ExternalLinkButton
