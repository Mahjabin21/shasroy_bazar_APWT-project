"use client"

import { useEffect, useRef } from "react"

interface ModalProps {
    title: string,
    subtitle?: string,
    onClose: () => void,
    children: React.ReactNode,
}


// A window over the page. Show it with a condition: {(open) ? (<Modal ...>) : (<></>)}
// The <dialog> element keeps the keyboard inside and closes with the Escape key.
export default function Modal({ title, subtitle, onClose, children }: ModalProps) {

    const box = useRef<HTMLDialogElement>(null)

    useEffect(() => {
        const dialog = box.current
        dialog?.showModal()

        return () => dialog?.close()
    }, [])

    return (
        <dialog ref={box} aria-label={title}
            className="m-auto w-[calc(100%-2rem)] max-w-xl max-h-[85%] overflow-y-auto rounded-2xl bg-surface text-ink p-5 sm:p-7 backdrop:bg-black/50"
            onCancel={(e) => { e.preventDefault(); onClose() }}
            onClick={(e) => { if (e.target == box.current) onClose() }}>
            <div onClick={(e) => e.stopPropagation()}>
                <h2 className="text-xl font-bold break-words">{title}</h2>
                {(subtitle) ? (<p className="text-muted mt-1">{subtitle}</p>) : (<></>)}
                {children}
            </div>
        </dialog>
    )
}
