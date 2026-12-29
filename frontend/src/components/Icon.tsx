// Значки сайта. Рисуем сами, чтобы ничего не загружать с чужих серверов.
const paths = {
    film: 'M4 5h16v14H4zM8 5v14M16 5v14M4 9h4M4 15h4M16 9h4M16 15h4',
    series: 'M3 7h18v12H3zM8 3l4 4 4-4M9 11l5 2.5L9 16z',
    cartoon: 'M12 21a8 8 0 1 0 0-16 8 8 0 0 0 0 16zM6 7a3 3 0 1 1 3-3M18 7a3 3 0 1 0-3-3M9.5 12v.5M14.5 12v.5M9 16c2 1.5 4 1.5 6 0',
    heart: 'M12 20S4 15 4 9.2A4.2 4.2 0 0 1 12 7a4.2 4.2 0 0 1 8 2.2C20 15 12 20 12 20z',
    search: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM16 16l5 5',
    play: 'M7 4.5v15l12-7.5z',
    plus: 'M12 5v14M5 12h14',
    check: 'M5 12.5l4.5 4.5L19 7.5',
    dice: 'M4 4h16v16H4zM8.5 8.5h.01M15.5 8.5h.01M12 12h.01M8.5 15.5h.01M15.5 15.5h.01',
    chart: 'M5 20V11M12 20V4M19 20v-6',
    settings: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 9a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM9 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4z',
    left: 'M15 5l-7 7 7 7',
    right: 'M9 5l7 7-7 7',
    star: 'M12 4l2.5 5.2 5.7.7-4.2 3.9 1.1 5.7L12 16.7l-5.1 2.8L8 13.8 3.8 9.9l5.7-.7z',
    home: 'M4 11l8-7 8 7v9h-5v-6H9v6H4z',
} as const

export type IconName = keyof typeof paths

export function Icon({ name, size = 20 }: { name: IconName; size?: number }) {
    return (
        <svg className="icon" width={size} height={size} viewBox="0 0 24 24" fill="none"
            stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"
            strokeLinejoin="round" aria-hidden="true">
            <path d={paths[name]} />
        </svg>
    )
}
