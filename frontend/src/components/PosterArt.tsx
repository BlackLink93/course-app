import { useId } from 'react'
import type { ReactNode } from 'react'

// Нарисованный постер для записи без картинки. Сцена зависит от жанра,
// а мелкие отличия — от названия, поэтому у одного фильма постер всегда один.

// Небо сверху, небо снизу, дальний план, ближний план, свет.
type Colors = [string, string, string, string, string]
type SceneProps = { colors: Colors; random: (index: number) => number; sky: string }

const genreColors: Record<string, Colors> = {
    'sci-fi': ['#141433', '#5b3a78', '#3a2559', '#1a1230', '#ffb38a'],
    drama: ['#2b3a4a', '#b0705c', '#5c3a42', '#2a1a20', '#ffd9a0'],
    thriller: ['#10181d', '#3f5a5c', '#22353a', '#0c1215', '#f4e3b0'],
    comedy: ['#7d1220', '#c22f34', '#a01c29', '#4c0a14', '#ffd66b'],
    crime: ['#1c1416', '#7a2a26', '#3a1a1c', '#120c0e', '#f2c48a'],
    animation: ['#57a6c4', '#ffe0a8', '#e98a5b', '#2f6d5e', '#d63a4a'],
    action: ['#3a0d12', '#f07a35', '#7c2320', '#1f0b0f', '#ffd98a'],
    adventure: ['#1e4a5c', '#f0b070', '#5f6f6a', '#1d2f33', '#fff0c4'],
    fantasy: ['#1d2b52', '#a78bb5', '#4d4a7d', '#1a1d3b', '#ffe9b8'],
    horror: ['#0d0a10', '#4a1420', '#200d16', '#080508', '#e8dcc8'],
    romance: ['#6b2a4a', '#f7a98b', '#a8506a', '#4a1c36', '#ffe6c2'],
    detective: ['#151b26', '#39465a', '#222b3a', '#0c1018', '#ffd98f'],
    history: ['#6b4a2c', '#ecc98d', '#a97e4c', '#3f2a1a', '#fff1cf'],
    war: ['#2f332a', '#b39a6a', '#565642', '#1e2119', '#ffe3a6'],
    documentary: ['#123238', '#4f9a94', '#1f5a5e', '#0b2226', '#f3efe0'],
    family: ['#3a6f9c', '#ffd9b0', '#d97a5f', '#3f5f4c', '#fff3d0'],
}
const fallbackColors: Colors = ['#3a141f', '#a34a50', '#6b2430', '#2a1a20', '#ffd9a8']

function Planet({ colors: [, , far, near, light], random, sky }: SceneProps) {
    const y = 95 + random(1) * 30
    return (
        <>
            <rect width="200" height="300" fill={sky} />
            {Array.from({ length: 26 }, (_, i) => (
                <circle key={i} cx={random(i + 10) * 200} cy={random(i + 50) * 190}
                    r={0.5 + random(i + 90)} fill="#fff" opacity={0.35 + random(i + 30) * 0.6} />
            ))}
            <circle cx="120" cy={y} r="48" fill={light} />
            <path d={`M120 ${y - 48}a48 48 0 1 1-46 62a62 62 0 0 0 46-62z`} fill={far} opacity=".55" />
            <ellipse cx="120" cy={y} rx="82" ry="15" fill="none" stroke={light} strokeWidth="4"
                transform={`rotate(-18 120 ${y})`} opacity=".85" />
            <path d={`M75 ${y - 16}a48 48 0 0 1 90 0l-90 32z`} fill={light} transform={`rotate(-4 120 ${y})`} />
            <path d="M0 232q50-34 104-14t96-22v104H0z" fill={far} />
            <path d="M0 262q60-26 112-8t88-14v60H0z" fill={near} />
            <path d="M46 254v-16h5v16z M48.5 238a4 4 0 1 1 .1 0z" fill={near} />
        </>
    )
}

function City({ colors: [, , far, near, light], random, sky }: SceneProps) {
    const lit = Math.floor(random(3) * 5)
    return (
        <>
            <rect width="200" height="300" fill={sky} />
            <circle cx={50 + random(2) * 100} cy="112" r="30" fill={light} opacity=".9" />
            <path d="M0 190h22v-40h30v26h20v-58h28v44h24v-30h34v52h18v-24h24v140H0z" fill={far} />
            <path d="M0 226h34v-34h44v22h30v-50h40v36h52v100H0z" fill={near} />
            {Array.from({ length: 5 }, (_, i) => (
                <rect key={i} x={114 + (i % 2) * 15} y={174 + Math.floor(i / 2) * 18}
                    width="8" height="10" fill={light} opacity={i === lit ? 1 : 0.18} />
            ))}
            <rect x="44" y="202" width="8" height="10" fill={light} opacity=".7" />
        </>
    )
}

function Road({ colors: [, , far, near, light], random, sky }: SceneProps) {
    const bend = 80 + random(1) * 40
    return (
        <>
            <rect width="200" height="300" fill={sky} />
            <path d="M0 150l34-24 40 20 42-34 48 32 36-18v60H0z" fill={far} />
            <rect y="160" width="200" height="140" fill={near} />
            <path d={`M${bend - 3} 160h6L190 300H10z`} fill={far} />
            <path d={`M${bend - 0.5} 172h1l1 12h-3zM${bend - 1.5} 194h4l2 20h-8zM${bend - 3} 230h8l4 36h-16z`} fill={light} opacity=".75" />
            <path d={`M${bend - 12} 157l-80 62 66-54zM${bend + 12} 157l80 62-66-54z`} fill={light} opacity=".28" />
            <circle cx={bend - 11} cy="157" r="5" fill={light} />
            <circle cx={bend + 11} cy="157" r="5" fill={light} />
        </>
    )
}

function Stage({ colors: [, , far, near, light], random, sky }: SceneProps) {
    const x = 85 + random(1) * 30
    return (
        <>
            <rect width="200" height="300" fill={near} />
            <path d={`M${x} 0L20 250h160z`} fill={light} opacity=".2" />
            <ellipse cx="100" cy="248" rx="82" ry="18" fill={light} opacity=".85" />
            <path d="M97 246v-78h6v78z" fill={near} />
            <rect x="92" y="140" width="16" height="32" rx="8" fill={near} />
            <path d="M84 160a16 16 0 0 0 32 0" fill="none" stroke={near} strokeWidth="4" />
            {[0, 1, 2, 3].map((i) => (
                <g key={i}>
                    <path d={`M${i * 14} 0h14q3 150-${i * 5 + 3} 300h-${i * 9 + 11}z`} fill={i % 2 ? far : sky} />
                    <path d={`M${200 - i * 14} 0h-14q-3 150 ${i * 5 + 3} 300h${i * 9 + 11}z`} fill={i % 2 ? far : sky} />
                </g>
            ))}
            <path d="M0 0h200v30q-20 22-40 0-20 22-40 0-20 22-40 0-20 22-40 0-20 22-40 0z" fill={far} />
        </>
    )
}

function Lamp({ colors: [, , far, near, light], random, sky }: SceneProps) {
    const x = 60 + random(1) * 50
    return (
        <>
            <rect width="200" height="300" fill={sky} />
            <path d="M0 60h42v240H0zM158 40h42v260h-42z" fill={far} />
            <path d={`M${x} 88L${x - 70} 262h150z`} fill={light} opacity=".28" />
            <rect y="258" width="200" height="42" fill={near} />
            <ellipse cx={x + 5} cy="262" rx="74" ry="11" fill={light} opacity=".5" />
            <path d={`M${x - 14} 88h28l-6-14h-16zM${x + 12} 76h26v184h5V71H${x + 10}z`} fill={near} />
            <path d={`M${x - 12} 258l3-62q9-14 20 0l4 62z`} fill={near} />
            <circle cx={x + 1} cy="186" r="8" fill={near} />
            <ellipse cx={x + 1} cy="181" rx="18" ry="3.5" fill={near} />
            <path d={`M${x - 9} 181l2-13q8-5 16 0l2 13z`} fill={near} />
        </>
    )
}

function Hills({ colors: [, , far, near, light], random, sky }: SceneProps) {
    const x = 60 + random(1) * 70
    return (
        <>
            <rect width="200" height="300" fill={sky} />
            <path d="M14 84q4-14 18-10 8-14 22-4 14 0 12 14zM132 58q4-12 16-9 8-11 20-3 12 0 10 12z" fill="#fff" opacity=".8" />
            <path d="M0 210q52-52 110-16t90-24v130H0z" fill={far} />
            <path d="M0 244q70-42 124-10t76-10v76H0z" fill={near} />
            <path d={`M${x} 90a32 36 0 0 1 32 36q-4 24-24 40h-16q-20-16-24-40a32 36 0 0 1 32-36z`} fill={light} />
            <path d={`M${x} 90q16 36 4 76h-8q-12-40 4-76z`} fill="#fff" opacity=".65" />
            <path d={`M${x - 8} 166l3 14M${x + 8} 166l-3 14`} stroke={near} strokeWidth="1.5" />
            <rect x={x - 7} y="179" width="14" height="10" rx="2" fill={near} />
        </>
    )
}

function Mountains({ colors: [, , far, near, light], random, sky }: SceneProps) {
    const x = 60 + random(1) * 80
    return (
        <>
            <rect width="200" height="300" fill={sky} />
            <circle cx={x} cy="140" r="38" fill={light} />
            <path d="M-10 236l58-84 32 40 42-70 88 114z" fill={far} />
            <path d="M122 122l20 26-16 8-10-8-12 6z" fill={light} opacity=".7" />
            <path d="M0 250l40-26 46 20 50-34 64 38v52H0z" fill={near} />
            <path d="M133 212l2-15q4-5 7 0l3 15z" fill={near} />
            <circle cx="138" cy="190" r="4" fill={near} />
            <path d="M147 188l1 26" stroke={near} strokeWidth="1.5" />
        </>
    )
}

function Forest({ colors: [, , far, near, light], random, sky }: SceneProps) {
    const tree = (x: number, base: number, h: number) =>
        `M${x} ${base - h}l${h * 0.2} ${h * 0.45}h-${h * 0.08}l${h * 0.16} ${h * 0.55}h-${h * 0.56}l${h * 0.16}-${h * 0.55}h-${h * 0.08}z`
    return (
        <>
            <rect width="200" height="300" fill={sky} />
            <circle cx={70 + random(1) * 60} cy="104" r="40" fill={light} />
            <path d={[12, 44, 80, 122, 156, 190].map((x, i) => tree(x, 250, 90 + random(i + 5) * 46)).join('')} fill={far} />
            <path d="M88 246v-34l14-14 14 14v34z" fill={near} />
            <rect x="98" y="218" width="8" height="11" fill={light} />
            <path d={[-4, 28, 168, 200].map((x, i) => tree(x, 300, 150 + random(i + 15) * 50)).join('')} fill={near} />
            <path d="M0 244q100-10 200 0v56H0z" fill={near} />
        </>
    )
}

function Sea({ colors: [, , far, near, light], random, sky }: SceneProps) {
    const x = 80 + random(1) * 40
    return (
        <>
            <rect width="200" height="300" fill={sky} />
            <path d={`M${x - 46} 178a46 46 0 0 1 92 0z`} fill={light} />
            <rect y="178" width="200" height="122" fill={far} />
            {[0, 1, 2, 3, 4].map((i) => (
                <rect key={i} x={x - 34 + i * 5 + random(i) * 6} y={188 + i * 12} width={68 - i * 11} height="3" rx="1.5" fill={light} opacity=".8" />
            ))}
            <path d="M0 262q100-24 200 0v38H0z" fill={near} />
            <path d="M84 256l3-32q5-6 9 0l2 32zM102 256l1-28q5-6 9 0l4 28z" fill={near} />
            <circle cx="92" cy="215" r="6" fill={near} />
            <circle cx="107" cy="219" r="6" fill={near} />
        </>
    )
}

function Castle({ colors: [, , far, near, light], random, sky }: SceneProps) {
    return (
        <>
            <rect width="200" height="300" fill={sky} />
            <circle cx={40 + random(1) * 40} cy="84" r="20" fill={light} />
            <path d="M0 230l40-50 36 30 60-70 64 80v80H0z" fill={far} />
            <path d="M82 236v-70h-3l13-28 13 28h-3v26h16v-54h-3l14-34 14 34h-3v62h14v-22h-3l12-24 12 24h-3v58z" fill={near} />
            <path d="M89 176h5v9h-5zM126 156h5v10h-5zM126 184h5v10h-5z" fill={light} />
            <path d="M0 252q70-40 200-14v62H0z" fill={near} />
        </>
    )
}

function Columns({ colors: [, , far, near, light], random, sky }: SceneProps) {
    return (
        <>
            <rect width="200" height="300" fill={sky} />
            <circle cx={60 + random(1) * 80} cy="96" r="26" fill={light} />
            <path d="M24 146l76-34 76 34v12H24z" fill={far} />
            {[34, 66, 98, 130, 156].map((x) => (
                <g key={x}>
                    <rect x={x - 3} y="160" width="17" height="6" fill={far} />
                    <rect x={x} y="166" width="11" height="70" fill={far} />
                    <rect x={x + 7} y="166" width="4" height="70" fill={near} opacity=".45" />
                </g>
            ))}
            <path d="M16 236h168v10H16zM4 246h192v12H4z" fill={far} />
            <path d="M0 262q100-16 200 0v38H0z" fill={near} />
        </>
    )
}

function Searchlights({ colors: [, , far, near, light], random, sky }: SceneProps) {
    const tilt = random(1) * 30
    return (
        <>
            <rect width="200" height="300" fill={sky} />
            <path d={`M50 240L${20 + tilt} 0h40zM150 240L${110 + tilt} 0h46z`} fill={light} opacity=".34" />
            <path d="M0 220l30-16 40 12 46-22 44 20 40-10v96H0z" fill={far} />
            <path d="M62 128l34 6 26-12-8 12 24 6-24 2 4 14-14-12-42-8z" fill={near} />
            <path d="M0 250q60-20 200-6v56H0z" fill={near} />
        </>
    )
}

function Lens({ colors: [, , far, near, light], random, sky }: SceneProps) {
    const x = 90 + random(1) * 20
    return (
        <>
            <rect width="200" height="300" fill={sky} />
            <circle cx={x} cy="128" r="82" fill={near} />
            <circle cx={x} cy="128" r="66" fill={far} />
            <path d={`M${x - 50} 128a50 50 0 0 1 100 0q-24-20-50-4t-50 4z`} fill={light} />
            <path d={`M${x - 50} 128q24 12 50-4t50 4a50 50 0 0 1-100 0z`} fill={near} />
            <circle cx={x + 18} cy="102" r="8" fill={far} />
            <path d={`M${x - 58} 104a62 62 0 0 1 34-36`} fill="none" stroke="#fff" strokeWidth="5" strokeLinecap="round" opacity=".6" />
        </>
    )
}

const scenes: Record<string, (props: SceneProps) => ReactNode> = {
    'sci-fi': Planet, drama: City, thriller: Road, comedy: Stage, crime: Lamp,
    animation: Hills, action: Mountains, adventure: Mountains, fantasy: Castle,
    horror: Forest, romance: Sea, detective: Lamp, history: Columns,
    war: Searchlights, documentary: Lens, family: Hills,
}

// Превращает строку в набор постоянных «случайных» чисел от 0 до 1.
function seeded(text: string) {
    let hash = 2166136261
    for (const char of text) hash = Math.imul(hash ^ char.charCodeAt(0), 16777619)
    return (index: number) => {
        let value = Math.imul(hash ^ (index + 1) * 374761393, 1274126177)
        value = Math.imul(value ^ value >>> 15, 2246822519)
        return ((value ^ value >>> 13) >>> 0) / 4294967296
    }
}

export function PosterArt({ title, genre }: { title: string; genre: string }) {
    const id = useId()
    const colors = genreColors[genre] ?? fallbackColors
    const Scene = scenes[genre] ?? Stage
    const longestWord = Math.max(0, ...title.split(/\s+/).map((word) => word.length))
    const size = title.length > 36 || longestWord >= 11 ? 'small'
        : title.length > 18 || longestWord > 8 ? 'medium' : 'large'

    return (
        <div className="poster-art">
            <svg viewBox="0 0 200 300" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
                <defs>
                    <linearGradient id={`${id}sky`} x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0" stopColor={colors[0]} />
                        <stop offset=".75" stopColor={colors[1]} />
                    </linearGradient>
                    <linearGradient id={`${id}shade`} x1="0" y1="0" x2="0" y2="1">
                        <stop offset=".5" stopColor={colors[3]} stopOpacity="0" />
                        <stop offset=".86" stopColor={colors[3]} />
                    </linearGradient>
                </defs>
                <Scene colors={colors} random={seeded(title)} sky={`url(#${id}sky)`} />
                <rect width="200" height="300" fill={`url(#${id}shade)`} />
            </svg>
            <span className={`poster-title poster-title-${size}`} aria-hidden="true">{title}</span>
        </div>
    )
}
