import { useEffect, useRef } from 'react'
import type { ReactNode } from 'react'

type DialogProps = { title: string; onClose: () => void; children: ReactNode }

// Окно поверх страницы. Браузерный <dialog> сам удерживает фокус и закрывается по Esc.
export function Dialog({ title, onClose, children }: DialogProps) {
    const ref = useRef<HTMLDialogElement>(null)

    useEffect(() => {
        const dialog = ref.current
        dialog?.showModal()
        return () => dialog?.close()
    }, [])

    return (
        <dialog ref={ref} aria-label={title}
            onCancel={(event) => { event.preventDefault(); onClose() }}
            onClick={(event) => { if (event.target === ref.current) onClose() }}>
            <div className="dialog-body">
                <h2>{title}</h2>
                {children}
            </div>
        </dialog>
    )
}
