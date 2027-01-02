// Критерии «Кино на вечер». Выбор и показанные фильмы хранятся на устройстве.
type Choice<T> = { value: T; label: string }

export const times: Choice<number>[] = [
    { value: 0, label: 'Сколько угодно' },
    { value: 45, label: 'До 45 минут' },
    { value: 100, label: 'До 1 ч 40 мин' },
    { value: 150, label: 'До 2 ч 30 мин' },
]

export const fames: Choice<string>[] = [
    { value: 'hits', label: 'Только хиты' },
    { value: 'known', label: 'Известные' },
    { value: 'any', label: 'Любые' },
    { value: 'rare', label: 'Малоизвестные' },
]

export const countries: Choice<string>[] = [
    { value: '', label: 'Любая' },
    { value: 'foreign', label: 'Только зарубежные' },
    { value: 'usa', label: 'США' },
    { value: 'russia', label: 'Россия' },
    { value: 'ussr', label: 'СССР' },
    { value: 'europe', label: 'Европа' },
    { value: 'japan', label: 'Япония' },
    { value: 'korea', label: 'Южная Корея' },
    { value: 'china', label: 'Китай и Гонконг' },
    { value: 'india', label: 'Индия' },
    { value: 'turkey', label: 'Турция' },
]

export const years: (Choice<string> & { from: number; to: number })[] = [
    { value: '', label: 'Любые', from: 0, to: 0 },
    { value: '2020', label: '2020-е', from: 2020, to: 2029 },
    { value: '2010', label: '2010-е', from: 2010, to: 2019 },
    { value: '2000', label: '2000-е', from: 2000, to: 2009 },
    { value: '1990', label: '1990-е', from: 1990, to: 1999 },
    { value: 'old', label: 'До 1990 года', from: 1900, to: 1989 },
]

export const ratings: Choice<number>[] = [
    { value: 5, label: 'От 5' },
    { value: 6, label: 'От 6' },
    { value: 7, label: 'От 7' },
    { value: 8, label: 'От 8' },
]

export const defaultFilters = { kind: '', genre: '', time: 0, fame: 'known', country: '', years: '', rating: 7 }
export type TonightFilters = typeof defaultFilters

const filtersKey = 'kinovecher-tonight'
const shownKey = 'kinovecher-tonight-shown'
const maxShown = 400

function read(key: string): unknown {
    try { return JSON.parse(localStorage.getItem(key) ?? 'null') } catch { return null }
}

function write(key: string, value: unknown): void {
    try { localStorage.setItem(key, JSON.stringify(value)) } catch { /* память браузера закрыта */ }
}

// Незнакомое значение (например, из старой версии сайта) меняем на обычное.
export function checkFilters(value: unknown, genreIds: string[]): TonightFilters {
    const saved = (value && typeof value === 'object' ? value : {}) as Partial<TonightFilters>
    const pick = <T>(wanted: T | undefined, allowed: T[], usual: T) =>
        wanted !== undefined && allowed.includes(wanted) ? wanted : usual
    const values = <T>(list: Choice<T>[]) => list.map((option) => option.value)
    return {
        kind: pick(saved.kind, ['movie', 'series'], defaultFilters.kind),
        genre: pick(saved.genre, genreIds, defaultFilters.genre),
        time: pick(saved.time, values(times), defaultFilters.time),
        fame: pick(saved.fame, values(fames), defaultFilters.fame),
        country: pick(saved.country, values(countries), defaultFilters.country),
        years: pick(saved.years, values(years), defaultFilters.years),
        rating: pick(saved.rating, values(ratings), defaultFilters.rating),
    }
}

export const loadFilters = (genreIds: string[]) => checkFilters(read(filtersKey), genreIds)
export const saveFilters = (filters: TonightFilters) => write(filtersKey, filters)

// 1 234 567 → «1,2 млн оценок», 412 300 → «412 тыс. оценок».
export function formatVotes(votes: number): string {
    const [value, unit] = votes >= 1_000_000 ? [Math.round(votes / 100_000) / 10, 'млн'] : [Math.round(votes / 1000), 'тыс.']
    return `${value.toLocaleString('ru-RU')} ${unit} оценок`
}

// Что уже показывали: такие фильмы предлагаем, только когда новые кончились.
export function loadShown(): Set<string> {
    const saved = read(shownKey)
    return new Set(Array.isArray(saved) ? saved.filter((key) => typeof key === 'string') : [])
}

export function rememberShown(keys: string[]): void {
    const shown = loadShown()
    for (const key of keys) {
        shown.delete(key)
        shown.add(key)
    }
    write(shownKey, [...shown].slice(-maxShown))
}
