type RatingPickerProps = {
    value: number | null
    onChange: (value: number | null) => void
}

const words = ['', 'Ужасно', 'Очень плохо', 'Плохо', 'Слабо', 'Средне', 'Неплохо', 'Хорошо', 'Очень хорошо', 'Отлично', 'Шедевр']

// Оценка от 1 до 10. Повторное нажатие на ту же цифру убирает оценку.
export function RatingPicker({ value, onChange }: RatingPickerProps) {
    return (
        <div className="rating-picker" role="group" aria-label="Оценка от 1 до 10">
            <div className="rating-buttons">
                {Array.from({ length: 10 }, (_, index) => index + 1).map((number) => (
                    <button key={number} type="button" aria-pressed={value === number}
                        className={value !== null && number <= value ? 'filled' : ''}
                        onClick={() => onChange(value === number ? null : number)}>
                        {number}
                    </button>
                ))}
            </div>
            <p className="hint">{value === null ? 'Без оценки' : `${value} из 10 · ${words[value]}`}</p>
        </div>
    )
}
