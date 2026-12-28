import { useState } from 'react'
import { getMediaSummary } from '../services/summary'
import type { MediaSummary, SummaryKind } from '../services/summary'

type SummaryPageProps = {
    accessToken: string
}

// Состояние расчёта: ещё не считали, считаем, готово или ошибка.
type SummaryState =
    | { status: 'idle' }
    | { status: 'pending' }
    | { status: 'success'; data: MediaSummary }
    | { status: 'error'; message: string }

export function SummaryPage({ accessToken }: SummaryPageProps) {
    const [kind, setKind] = useState<SummaryKind>('all')
    const [summary, setSummary] = useState<SummaryState>({ status: 'idle' })
    const pending = summary.status === 'pending'

    async function calculate() {
        if (pending) return
        setSummary({ status: 'pending' })
        try {
            const data = await getMediaSummary(kind, accessToken)
            setSummary({ status: 'success', data })
        } catch (error: unknown) {
            setSummary({
                status: 'error',
                message: error instanceof Error
                    ? error.message : 'Не удалось рассчитать сводку.',
            })
        }
    }

    // Выбран другой тип — прежние числа больше не подходят.
    function changeKind(value: string) {
        if (value === 'all' || value === 'movie' || value === 'series') {
            setKind(value)
            setSummary({ status: 'idle' })
        }
    }

    return (
        <section>
            <h1>Сводка</h1>
            <p>Сводку считает сервер по вашим записям в базе.</p>

            <label htmlFor="summary-kind">Что считать</label>
            <select id="summary-kind" value={kind} disabled={pending}
                onChange={(event) => changeKind(event.target.value)}>
                <option value="all">Всё</option>
                <option value="movie">Только фильмы</option>
                <option value="series">Только сериалы</option>
            </select>

            <button type="button" onClick={() => void calculate()} disabled={pending}>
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