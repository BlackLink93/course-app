import { useEffect, useState } from 'react'
import { isSafeUrl } from '../lib/watchUrl'
import { errorText, kindLabels } from '../lib/text'
import { getLinkRequests, reviewLinkRequest } from '../services/sharedLinks'
import type { LinkRequest } from '../services/sharedLinks'
import { useStore } from '../store/context'
import { Icon } from './Icon'

// Ссылки, которые вставили другие пользователи. Видит только владелец сайта: это решает база.
// Пока новых ссылок нет, на главной блок не показываем.
export function LinkRequests({ home = false }: { home?: boolean }) {
    const { canShareLinks, refreshSharedLinks, notify } = useStore()
    const [requests, setRequests] = useState<LinkRequest[] | null>(null)
    const [error, setError] = useState('')
    const [pendingId, setPendingId] = useState('')

    useEffect(() => {
        if (!canShareLinks) return
        let active = true
        getLinkRequests()
            .then((found) => { if (active) setRequests(found) })
            .catch((reason: unknown) => { if (active) setError(errorText(reason, '')) })
        return () => { active = false }
    }, [canShareLinks])

    if (!canShareLinks) return null
    const fresh = requests?.filter((request) => request.status === 'pending') ?? []
    const approved = requests?.filter((request) => request.status === 'approved') ?? []
    if (home && fresh.length === 0) return null

    async function review(request: LinkRequest, approve: boolean) {
        setPendingId(request.id)
        try {
            await reviewLinkRequest(request.id, approve)
            setRequests((current) => (current ?? []).flatMap((entry) =>
                entry.id !== request.id ? [entry] : approve ? [{ ...entry, status: 'approved' as const }] : []))
            refreshSharedLinks()
            notify(approve ? 'success' : 'info', approve ? 'Ссылка стала общей' : 'Ссылка не общая', `«${request.title}»`)
        } catch (reason: unknown) {
            notify('error', 'Не получилось', errorText(reason, ''))
        } finally {
            setPendingId('')
        }
    }

    function row(request: LinkRequest) {
        const safe = isSafeUrl(request.url)
        return (
            <li key={request.id}>
                <span>
                    <b>{request.title}</b>
                    <span className="hint">{kindLabels[request.kind]} · {request.year}</span>
                    {safe && (
                        <a href={request.url} target="_blank" rel="noopener noreferrer">
                            {new URL(request.url).hostname} ↗
                        </a>
                    )}
                </span>
                <span className="actions">
                    {request.status === 'pending' && (
                        <button type="button" className="button button-small" disabled={pendingId !== ''}
                            onClick={() => void review(request, true)}>
                            <Icon name="check" size={16} /> Сделать общей
                        </button>
                    )}
                    <button type="button" className="button button-small button-outline" disabled={pendingId !== ''}
                        onClick={() => void review(request, false)}>
                        {request.status === 'pending' ? 'Отклонить' : 'Убрать из общих'}
                    </button>
                </span>
            </li>
        )
    }

    const content = (
        <>
            <h2>Ссылки пользователей{fresh.length > 0 && <span className="count">{fresh.length}</span>}</h2>
            <p className="hint">Откройте ссылку и проверьте, что там нужный фильм. После одобрения её получат все, у кого он есть.</p>
            {error && <p role="alert" className="field-error">{error}</p>}
            {fresh.length > 0
                ? <ul className="link-requests">{fresh.map(row)}</ul>
                : requests && <p>Новых ссылок нет.</p>}
            {!home && approved.length > 0 && (
                <details className="link-approved">
                    <summary>Одобренные: {approved.length}</summary>
                    <ul className="link-requests">{approved.map(row)}</ul>
                </details>
            )}
        </>
    )
    return home
        ? <section className="container section" aria-label="Ссылки пользователей">{content}</section>
        : <section>{content}</section>
}
