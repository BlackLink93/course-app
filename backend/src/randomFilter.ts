// Критерии случайного выбора для «Кино на вечер».

// Известность меряем числом оценок на Кинопоиске: [от, до].
export const fameVotes = {
    hits: [250_000, 99_999_999],
    known: [100_000, 99_999_999],
    any: [5_000, 99_999_999],
    rare: [2_000, 30_000],
} as const

const exSoviet = ['Россия', 'СССР', 'Казахстан', 'Украина', 'Беларусь', 'Узбекистан', 'Кыргызстан', 'Армения', 'Грузия',
    'Азербайджан', 'Молдова', 'Таджикистан']

// Местные фильмы набирают много оценок на Кинопоиске, но в мире их почти не знают.
// Поэтому в «Хитах» и «Известных» смотрим ещё и на число оценок IMDb, если страну не выбрали.
export const minImdbVotes = 3_000

// «!» перед страной исключает её из поиска.
export const countryGroups = {
    foreign: exSoviet.map((name) => `!${name}`),
    usa: ['США'],
    russia: ['Россия'],
    ussr: ['СССР'],
    europe: ['Великобритания', 'Франция', 'Германия', 'Италия', 'Испания', 'Швеция', 'Дания', 'Норвегия', 'Польша',
        'Ирландия', 'Бельгия', 'Нидерланды', 'Австрия', 'Финляндия'],
    japan: ['Япония'],
    korea: ['Корея Южная'],
    china: ['Китай', 'Гонконг'],
    india: ['Индия'],
    turkey: ['Турция'],
} as const

export type RandomFilter = {
    kind: 'movie' | 'series' | null
    genre: string | null
    minutes: number | null
    fame: keyof typeof fameVotes
    country: keyof typeof countryGroups | null
    from: number | null
    to: number | null
    rating: number
}
