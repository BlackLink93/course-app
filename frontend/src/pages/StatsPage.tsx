import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router'
import { GoalCard } from '../components/GoalCard'
import { Icon } from '../components/Icon'
import { useSlow } from '../hooks/useSlow'
import { calculateLocalStats } from '../lib/demoData'
import { errorText, formatDate, formatMinutes, plural } from '../lib/text'
import { downloadWrappedImage } from '../lib/wrappedExport'
import { getStats } from '../services/stats'
import type { MediaStats, StatsKind } from '../services/stats'
import { useStore } from '../store/context'

type Result =
    | { key: string; status: 'success'; data: MediaStats }
    | { key: string; status: 'error'; message: string }

function monthsFor(year: number | null): { key: string; name: string }[] {
    if (year !== null) {
        return Array.from({ length: 12 }, (_, month) => {
            const date = new Date(year, month, 1)
            return {
                key: `${year}-${String(month + 1).padStart(2, '0')}`,
                name: date.toLocaleDateString('ru-RU', { month: 'short' }).slice(0, 3),
            }
        })
    }
    const now = new Date()
    return Array.from({ length: 12 }, (_, index) => {
        const date = new Date(now.getFullYear(), now.getMonth() - 11 + index, 1)
        return {
            key: `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`,
            name: date.toLocaleDateString('ru-RU', { month: 'short' }).slice(0, 3),
        }
    })
}

// Тепловая карта просмотров по дням (52 недели × 7 дней, как на GitHub).
function ActivityHeatmap({ days, year }: { days: Record<string, number>; year: number | null }) {
    const end = year !== null ? new Date(year, 11, 31) : new Date()
    const totalDays = 52 * 7
    const start = new Date(end.getFullYear(), end.getMonth(), end.getDate() - totalDays + 1)
    const cells: { key: string; count: number; level: number }[] = []

    for (let i = 0; i < totalDays; i += 1) {
        const d = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i)
        const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
        const count = days[key] ?? 0
        const level = count === 0 ? 0 : count === 1 ? 1 : count === 2 ? 2 : 3
        cells.push({ key, count, level })
    }

    return (
        <div className="heatmap-wrap">
            <div className="heatmap" role="img" aria-label="Календарь просмотров за год">
                {cells.map((cell) => (
                    <span key={cell.key} className={`heat-cell heat-${cell.level}`}
                        title={`${formatDate(cell.key)}: ${cell.count === 0 ? 'нет просмотров' : plural(cell.count, 'просмотр', 'просмотра', 'просмотров')}`} />
                ))}
            </div>
            <div className="heatmap-legend">
                <span className="hint">Меньше</span>
                {[0, 1, 2, 3].map((lvl) => <span key={lvl} className={`heat-cell heat-${lvl}`} />)}
                <span className="hint">Больше</span>
            </div>
        </div>
    )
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

function StatsView({ data, kind, year }: { data: MediaStats; kind: StatsKind; year: number | null }) {
    const topGenre = Math.max(1, ...data.genres.map((genre) => genre.watched))

    if (data.watched === 0 && data.seriesEpisodes === 0) {
        return (
            <div className="empty">
                <h2>Пока считать нечего</h2>
                <p>
                    {year
                        ? `За ${year} год нет записей с датой просмотра.`
                        : 'Отметьте первый просмотренный фильм или сериал, и здесь появятся цифры.'}
                </p>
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

    const diffText = data.vsTmdb.avgDiff === null
        ? ''
        : data.vsTmdb.avgDiff > 0
            ? `В среднем ваши оценки на +${data.vsTmdb.avgDiff.toLocaleString('ru-RU')} выше рейтинга TMDB.`
            : data.vsTmdb.avgDiff < 0
                ? `Вы строже зрителей TMDB в среднем на ${Math.abs(data.vsTmdb.avgDiff).toLocaleString('ru-RU')} балла.`
                : 'Ваши оценки в среднем точно совпадают с рейтингом TMDB.'

    return (
        <>
            <dl className="figures">
                <div><dd>{data.watched}</dd><dt>{year ? `просмотрено в ${year}` : `просмотрено из ${data.total}`}</dt></div>
                <div><dd>{data.averageRating?.toLocaleString('ru-RU') ?? '—'}</dd><dt>средняя оценка</dt></div>
                <div><dd>{timeFigure}</dd><dt>{timeLabel}</dt></div>
                <div><dd>{data.favorites}</dd><dt>в избранном</dt></div>
            </dl>

            <div className="stats-grid">
                <section>
                    <h2>{year ? `Просмотры в ${year} году` : 'Просмотры за год'}</h2>
                    <Columns values={monthsFor(year).map(({ key, name }) => ({ name, value: data.months[key] ?? 0 }))} />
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

            <section className="stats-block">
                <h2>Календарь просмотров</h2>
                <ActivityHeatmap days={data.days} year={year} />
            </section>

            {data.vsTmdb.count > 0 && (
                <section className="stats-block">
                    <h2>Мои оценки vs TMDB</h2>
                    <p className="hint">{diffText}</p>
                    <div className="stats-grid stats-grid-compact">
                        {data.vsTmdb.higher.length > 0 && (
                            <div>
                                <h3>Вы оценили выше TMDB</h3>
                                <ol className="best">
                                    {data.vsTmdb.higher.map((item) => (
                                        <li key={item.id}>
                                            <Link to={`/media/${item.id}`}>{item.title}</Link>
                                            <span className="diff-tag diff-up">
                                                {item.rating} vs {item.tmdbRating} (+{item.diff})
                                            </span>
                                        </li>
                                    ))}
                                </ol>
                            </div>
                        )}
                        {data.vsTmdb.lower.length > 0 && (
                            <div>
                                <h3>Вы оценили строже TMDB</h3>
                                <ol className="best">
                                    {data.vsTmdb.lower.map((item) => (
                                        <li key={item.id}>
                                            <Link to={`/media/${item.id}`}>{item.title}</Link>
                                            <span className="diff-tag diff-down">
                                                {item.rating} vs {item.tmdbRating} ({item.diff})
                                            </span>
                                        </li>
                                    ))}
                                </ol>
                            </div>
                        )}
                    </div>
                </section>
            )}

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
    const [year, setYear] = useState<number | null>(null)
    const [attempt, setAttempt] = useState(0)
    const [result, setResult] = useState<Result | null>(null)
    const key = `${kind}:${year ?? 'all'}:${attempt}`

    const demoData = useMemo(
        () => isDemo ? calculateLocalStats(items, genres, kind, year) : null,
        [isDemo, items, genres, kind, year],
    )

    useEffect(() => {
        if (isDemo) return
        const requestKey = `${kind}:${year ?? 'all'}:${attempt}`
        let active = true
        getStats(kind, year)
            .then((data) => { if (active) setResult({ key: requestKey, status: 'success', data }) })
            .catch((error: unknown) => {
                if (active) setResult({ key: requestKey, status: 'error', message: errorText(error, 'Не удалось посчитать.') })
            })
        return () => { active = false }
    }, [kind, year, attempt, isDemo])

    const current = isDemo && demoData
        ? { key, status: 'success' as const, data: demoData }
        : result?.key === key ? result : null
    const slow = useSlow(current === null)
    const availableYears = current?.status === 'success' ? current.data.years : []

    return (
        <section className="container section">
            <div className="section-head">
                <h1>Статистика</h1>
                <div className="actions">
                    <div className="segmented" role="group" aria-label="Что считать">
                        {([['all', 'Всё'], ['movie', 'Фильмы'], ['series', 'Сериалы']] as const).map(([value, label]) => (
                            <button key={value} type="button" aria-pressed={kind === value} onClick={() => setKind(value)}>{label}</button>
                        ))}
                    </div>
                    {availableYears.length > 0 && (
                        <select aria-label="Период" className="year-select" value={year ?? ''}
                            onChange={(event) => setYear(event.target.value ? Number(event.target.value) : null)}>
                            <option value="">За всё время</option>
                            {availableYears.map((y) => <option key={y} value={y}>{y} год</option>)}
                        </select>
                    )}
                    {current?.status === 'success' && current.data.watched > 0 && (
                        <button type="button" className="button button-small button-outline"
                            onClick={() => downloadWrappedImage(current.data, year)}>
                            <Icon name="download" size={16} /> Скачать итоги (PNG)
                        </button>
                    )}
                </div>
            </div>

            <div style={{ marginBottom: 24 }}><GoalCard /></div>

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
            {current?.status === 'success' && <StatsView data={current.data} kind={kind} year={year} />}
        </section>
    )
}
