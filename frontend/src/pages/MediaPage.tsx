import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { MediaCard } from '../components/MediaCard'
import { MediaFiltersForm } from '../components/MediaFiltersForm'
import { ItemsStatus } from '../components/ItemsStatus'
import { emptyMediaFilters, getMediaEntries } from '../services/media'
import type { MediaFilters } from '../services/media'
import type { MediaItem } from '../types/media'

// Результат загрузки помечен ключом «фильтры + номер попытки».
// Показываем его, только если ключ совпадает с текущими фильтрами.
type ListResult =
    | { key: string; status: 'success'; items: MediaItem[] }
    | { key: string; status: 'error'; message: string }

export function MediaPage() {
    // Применённые фильтры — единственный источник для запроса.
    const [filters, setFilters] = useState<MediaFilters>(emptyMediaFilters)
    const [attempt, setAttempt] = useState(0)
    const [result, setResult] = useState<ListResult | null>(null)
    // Меняется при сбросе из сообщения «ничего не найдено»,
    // чтобы панель фильтров очистила свои поля.
    const [formKey, setFormKey] = useState(0)
    const requestKey = `${JSON.stringify(filters)}:${attempt}`

    useEffect(() => {
        const key = `${JSON.stringify(filters)}:${attempt}`
        let active = true

        getMediaEntries(filters)
            .then((items) => {
                if (active) setResult({ key, status: 'success', items })
            })
            .catch((error: unknown) => {
                if (!active) return
                setResult({
                    key,
                    status: 'error',
                    message: error instanceof Error
                        ? error.message : 'Не удалось загрузить записи.',
                })
            })

        return () => {
            active = false
        }
    }, [filters, attempt])

    const current = result !== null && result.key === requestKey ? result : null
    const loading = current === null
    const hasFilters =
        filters.query !== '' ||
        filters.status !== 'all' ||
        filters.genreId !== 'all'

    function resetFilters() {
        setFilters(emptyMediaFilters)
        setFormKey((value) => value + 1)
    }

    function retry() {
        setAttempt((value) => value + 1)
    }

    return (
        <section>
            <h1>Мои фильмы и сериалы</h1>
            <Link to="/media/new">Добавить запись</Link>

            <MediaFiltersForm key={formKey} value={filters}
                pending={loading} onApply={setFilters} />

            {current === null ? null
                : current.status === 'error' ? (
                    <ItemsStatus load={{ status: 'error', message: current.message }}
                        onRetry={retry} />
                ) : current.items.length === 0 ? (
                    hasFilters ? (
                        <div className="notice">
                            <p>По выбранным фильтрам ничего не найдено.</p>
                            <button type="button" onClick={resetFilters}>Сбросить фильтры</button>
                        </div>
                    ) : (
                        <p>Записей пока нет. <Link to="/media/new">Добавьте первую</Link></p>
                    )
                ) : (
                    <div className="media-list">
                        {current.items.map((item) => (
                            <MediaCard key={item.id} item={item} />
                        ))}
                    </div>
                )}
        </section>
    )
}