import { useEffect, useRef } from 'react'
import type { ReactNode } from 'react'
import { createPortal } from 'react-dom'

// wide — большое окно с фильмом. Случайный щелчок мимо его не закрывает.
type DialogProps = { title: string; wide?: boolean; onClose: () => void; children: ReactNode }

// Окно поверх страницы. Браузерный <dialog> сам удерживает фокус и закрывается по Esc.
// Рисуем его в конце страницы, чтобы на него не влияли цвета блока, откуда его открыли.
export function Dialog({ title, wide = false, onClose, children }: DialogProps) {
    const ref = useRef<HTMLDialogElement>(null)

    useEffect(() => {
        const dialog = ref.current
        if (!dialog || dialog.open) return
        dialog.showModal()
        return () => {
            if (dialog.open) dialog.close()
        }
    }, [])

    return createPortal(
        <dialog ref={ref} aria-label={title} className={wide ? 'dialog-wide' : undefined}
            onCancel={(event) => { event.preventDefault(); onClose() }}
            onKeyDown={(event) => {
                // В input[type="search"] Chrome перехватывает Esc для очистки поля — закрываем окно явно.
                if (event.key === 'Escape') {
                    event.preventDefault()
                    onClose()
                }
            }}
            onClick={(event) => { if (!wide && event.target === ref.current) onClose() }}>
            <div className="dialog-body">
                <h2>{title}</h2>
                {wide && <button type="button" className="dialog-close" aria-label="Закрыть окно" onClick={onClose}>×</button>}
                {children}
            </div>
        </dialog>,
        document.body,
    )
}
