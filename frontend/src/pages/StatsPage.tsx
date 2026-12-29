import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router'
import { useSlow } from '../hooks/useSlow'
import { calculateLocalStats } from '../lib/demoData'
import { errorText, formatMinutes, plural } from '../lib/text'
import { getStats } from '../services/stats'
import type { MediaStats, StatsKind } from '../services/stats'
import { useStore } from '../store/context'

type Result =
    | { key: string; status: 'success'; data: MediaStats }
    | { key: string; status: 'error'; message: string }

// Последние 12 месяцев по часам пользователя: ключ 2026-12 и короткое имя.
function lastMonths(): { key: string; name: string }[] {
    const now = new Date()
    return Array.from({ length: 12 }, (_, index) => {
        const date = new Date(now.getFullYear(), now.getMonth() - 11 + index, 1)
        return {
            key: `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`,
            name: date.toLocaleDateString('ru-RU', { month: 'short' }).slice(0, 3),
        }
    })
}

function Columns({ values }: { values: { name: string; value: number }[] }) {
    const max = Math.max(1, ...values.map((item) => item.value))
    return (
        <ul className="columns">
            {values.map((item, index) => (
                <li key={index}>
                    <span className="columns-value">{item.value || ''}</span>
                    <span className="columns-bar" style={{ height: `${(item.value / max) * 130}px` }} />
                    <span className="columns-name">{item.name}</span>
                </li>
            ))}
        </ul>
    )
}

function StatsView({ data, kind }: { data: MediaStats; kind: StatsKind }) {
    const topGenre = Math.max(1, ...data.genres.map((genre) => genre.watched))

    if (data.watched === 0 && data.seriesEpisodes === 0) {
        return (
            <div className="empty">
                <h2>Пока считать нечего</h2>
                <p>Отметьте первый просмотренный фильм или сериал, и здесь появятся цифры.</p>
            </div>
        )
    }

    let timeFigure: string
    let timeLabel: string
    if (kind === 'movie') {
        timeFigure = data.movieMinutes > 0 ? formatMinutes(data.movieMinutes) : '—'
        timeLabel = 'за фильмами с указанной длительностью'
    } else if (kind === 'series') {
        timeFigure = data.seriesMinutes > 0
            ? formatMinutes(data.seriesMinutes)
            : data.seriesEpisodes > 0 ? plural(data.seriesEpisodes, 'серия', 'серии', 'серий') : '—'
        timeLabel = data.seriesMinutes > 0
            ? `за сериалами (${plural(data.seriesEpisodes, 'серия', 'серии', 'серий')})`
            : 'просмотрено серий'
    } else {
        timeFigure = data.totalMinutes > 0 ? formatMinutes(data.totalMinutes) : '—'
        timeLabel = data.seriesEpisodes > 0
            ? `всего (${plural(data.seriesEpisodes, 'серия', 'серии', 'серий')})`
            : 'за фильмами с указанной длительностью'
    }

    return (
        <>
            <dl className="figures">
                <div><dd>{data.watched}</dd><dt>просмотрено из {data.total}</dt></div>
                <div><dd>{data.averageRating?.toLocaleString('ru-RU') ?? '—'}</dd><dt>средняя оценка</dt></div>
                <div><dd>{timeFigure}</dd><dt>{timeLabel}</dt></div>
                <div><dd>{data.favorites}</dd><dt>в избранном</dt></div>
            </dl>

            <div className="stats-grid">
                <section>
                    <h2>Просмотры за год</h2>
                    <Columns values={lastMonths().map(({ key, name }) => ({ name, value: data.months[key] ?? 0 }))} />
                    {data.watchedWithoutDate > 0 && (
                        <p className="hint" style={{ marginTop: 10 }}>
                            У {plural(data.watchedWithoutDate, 'записи', 'записей', 'записей')} не указана дата просмотра — они не показаны на графике.
                        </p>
                    )}
                </section>
                <section>
                    <h2>Мои оценки</h2>
                    <Columns values={data.ratings.map((value, index) => ({ name: String(index + 1), value }))} />
                </section>
                <section>
                    <h2>Любимые жанры</h2>
                    <ul className="bars">
                        {data.genres.slice(0, 6).map((genre) => (
                            <li key={genre.id}>
                                <Link to={`/media?genre=${encodeURIComponent(genre.id)}&status=watched`}>{genre.name}</Link>
                                <span className="bars-track"><span style={{ width: `${(genre.watched / topGenre) * 100}%` }} /></span>
                                <span>{genre.watched}{genre.averageRating !== null && ` · ★ ${genre.averageRating.toLocaleString('ru-RU')}`}</span>
                            </li>
                        ))}
                    </ul>
                </section>
                <section>
                    <h2>Лучшее по моей версии</h2>
                    {data.best.length === 0 ? <p className="hint">Оценок пока нет.</p> : (
                        <ol className="best">
                            {data.best.map((item) => (
                                <li key={item.id}><Link to={`/media/${item.id}`}>{item.title}</Link><b>{item.rating}</b></li>
                            ))}
                        </ol>
                    )}
                </section>
            </div>
            <p className="hint">
                Сейчас смотрю: {data.watching}. В планах: {plural(data.planned, 'запись', 'записи', 'записей')}.
                {data.dropped > 0 && ` Брошено: ${data.dropped}.`}
                {data.rewatches > 0 && ` Пересмотров: ${data.rewatches}.`}
            </p>
        </>
    )
}

export function StatsPage() {
    const { isDemo, items, genres } = useStore()
    const [kind, setKind] = useState<StatsKind>('all')
    const [attempt, setAttempt] = useState(0)
    const [result, setResult] = useState<Result | null>(null)
    const key = `${kind}:${attempt}`

    const demoData = useMemo(
        () => isDemo ? calculateLocalStats(items, genres, kind) : null,
        [isDemo, items, genres, kind],
    )

    useEffect(() => {
        if (isDemo) return
        const requestKey = `${kind}:${attempt}`
        let active = true
        getStats(kind)
            .then((data) => { if (active) setResult({ key: requestKey, status: 'success', data }) })
            .catch((error: unknown) => {
                if (active) setResult({ key: requestKey, status: 'error', message: errorText(error, 'Не удалось посчитать.') })
            })
        return () => { active = false }
    }, [kind, attempt, isDemo])

    const current = isDemo && demoData
        ? { key, status: 'success' as const, data: demoData }
        : result?.key === key ? result : null
    const slow = useSlow(current === null)

    return (
        <section className="container section">
            <div className="section-head">
                <h1>Статистика</h1>
                <div className="segmented" role="group" aria-label="Что считать">
                    {([['all', 'Всё'], ['movie', 'Фильмы'], ['series', 'Сериалы']] as const).map(([value, label]) => (
                        <button key={value} type="button" aria-pressed={kind === value} onClick={() => setKind(value)}>{label}</button>
                    ))}
                </div>
            </div>
            {current === null && (
                <p role="status" className="empty">
                    {slow ? 'Сервер просыпается, это может занять около минуты…' : 'Считаем…'}
                </p>
            )}
            {current?.status === 'error' && (
                <div className="empty">
                    <p role="alert">{current.message}</p>
                    <button type="button" className="button" onClick={() => setAttempt(attempt + 1)}>Повторить</button>
                </div>
            )}
            {current?.status === 'success' && <StatsView data={current.data} kind={kind} />}
        </section>
    )
}
