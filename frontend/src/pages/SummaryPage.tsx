import { useState } from 'react'
import { ItemsStatus } from '../components/ItemsStatus'
import { getMediaSummary } from '../services/summary'
import type { MediaSummary } from '../services/summary'
import type { ItemsLoad, MediaItem } from '../types/media'

type SummaryPageProps = {
    items: MediaItem[]
    load: ItemsLoad
    onRetry: () => void
}

// Состояние расчёта: ещё не считали, считаем, готово или ошибка.
type SummaryState =
    | { status: 'idle' }
    | { status: 'pending' }
    | { status: 'success'; data: MediaSummary }
    | { status: 'error'; message: string }

export function SummaryPage({ items, load, onRetry }: SummaryPageProps) {
    const [summary, setSummary] = useState<SummaryState>({ status: 'idle' })

    async function calculate() {
        if (summary.status === 'pending') return
        setSummary({ status: 'pending' })
        try {
            const data = await getMediaSummary(items)
            setSummary({ status: 'success', data })
        } catch (error: unknown) {
            setSummary({
                status: 'error',
                message: error instanceof Error
                    ? error.message : 'Не удалось рассчитать сводку.',
            })
        }
    }

    // Пока список записей не загружен из Supabase, считать нечего.
    if (load.status !== 'success') {
        return (
            <section>
                <h1>Сводка</h1>
                <ItemsStatus load={load} onRetry={onRetry} />
            </section>
        )
    }

    return (
        <section>
            <h1>Сводка</h1>
            <p>Сводку считает отдельный сервер по вашим записям.</p>
            <button type="button" onClick={() => void calculate()}
                disabled={summary.status === 'pending'}>
                Рассчитать
            </button>

            {summary.status === 'idle' && <p>Сводка ещё не рассчитана.</p>}
            {summary.status === 'pending' && <p role="status">Считаем…</p>}
            {summary.status === 'error' && (
                <p role="alert" className="notice">{summary.message}</p>
            )}
            {summary.status === 'success' && (
                <dl>
                    <dt>Всего записей</dt>
                    <dd>{summary.data.total}</dd>
                    <dt>Просмотрено</dt>
                    <dd>{summary.data.watched}</dd>
                    <dt>Средняя оценка просмотренных</dt>
                    <dd>{summary.data.averageRating ?? '—'}</dd>
                </dl>
            )}
        </section>
    )
} 