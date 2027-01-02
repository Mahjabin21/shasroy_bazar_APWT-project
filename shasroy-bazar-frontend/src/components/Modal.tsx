"use client"

import { useEffect, useRef } from "react"
import Icon from "@/components/Icon"

interface ModalProps {
    title: string,
    subtitle?: string,
    success?: boolean,   // a green tick above a centred title
    onClose: () => void,
    children: React.ReactNode,
}


// A window over the page. Show it with a condition: {(open) ? (<Modal ...>) : (<></>)}
// The <dialog> element keeps the keyboard inside and closes with the Escape key.
export default function Modal({ title, subtitle, success, onClose, children }: ModalProps) {

    const box = useRef<HTMLDialogElement>(null)

    useEffect(() => {
        const dialog = box.current
        dialog?.showModal()

        return () => dialog?.close()
    }, [])

    return (
        <dialog ref={box} aria-label={title}
            className={((success) ? "max-w-md" : "max-w-xl") + " m-auto w-[calc(100%-2rem)] max-h-[85%] overflow-y-auto rounded-2xl bg-surface text-ink p-5 sm:p-7 backdrop:bg-black/50"}
            onCancel={(e) => { e.preventDefault(); onClose() }}
            onClick={(e) => { if (e.target == box.current) onClose() }}>
            <div onClick={(e) => e.stopPropagation()}>
                <div className={(success) ? "text-center" : ""}>
                    {(success) ? (<span className="size-16 rounded-full bg-primary text-white inline-flex items-center justify-center mb-3"><Icon name="check" size={32} /></span>) : (<></>)}
                    <h2 className="text-xl font-bold break-words">{title}</h2>
                    {(subtitle) ? (<p className="text-muted mt-1">{subtitle}</p>) : (<></>)}
                </div>
                {children}
            </div>
        </dialog>
    )
}
