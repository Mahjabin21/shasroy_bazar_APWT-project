"use client"

import { createContext, useCallback, useContext, useEffect, useState } from "react"
import Icon from "./Icon"

type Note = {
    id: number,
    text: string,
    kind: "success" | "error",
}

type ShowToast = (text: string, kind?: "success" | "error") => void

const ToastContext = createContext<ShowToast>(() => { })


// Example: const showToast = useToast()  then  showToast("Zone saved.")
export function useToast() {
    return useContext(ToastContext)
}


// Placed once in the root layout, so a message stays while the page changes
export function ToastProvider({ children }: { children: React.ReactNode }) {

    let [note, setNote] = useState<Note | null>(null)

    const showToast = useCallback<ShowToast>((text, kind = "success") => {
        setNote({ id: Date.now(), text: text, kind: kind })
    }, [])

    // success messages go away by themselves, errors stay until they are closed
    useEffect(() => {
        if (note == null || note.kind == "error") {
            return
        }

        const timer = setTimeout(() => setNote(null), 4000)
        return () => clearTimeout(timer)
    }, [note])

    return (
        <ToastContext.Provider value={showToast}>
            {children}

            <div aria-live="polite" className="fixed z-50 top-20 inset-x-4 sm:left-auto sm:right-10 sm:top-28 sm:w-96 pointer-events-none">
                {
                    (note) ? (
                        <div key={note.id} role={(note.kind == "error") ? "alert" : "status"}
                            className={"pointer-events-auto flex items-start gap-3 border rounded-[10px] shadow-lg font-medium px-4 py-3.5 " + ((note.kind == "error") ? "bg-red-50 border-red-200 text-danger" : "bg-mint-soft border-mint-line text-primary")}>
                            <span className="flex-1 min-w-0 break-words">{note.text}</span>
                            <button className="cursor-pointer p-1 -m-1" aria-label="Close message" onClick={() => setNote(null)}><Icon name="close" size={18} /></button>
                        </div>
                    ) : (<></>)
                }
            </div>
        </ToastContext.Provider>
    )
}
