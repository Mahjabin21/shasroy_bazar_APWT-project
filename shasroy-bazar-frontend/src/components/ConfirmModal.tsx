"use client"

import { useState } from "react"
import Modal from "./Modal"
import Message from "./Message"

interface ConfirmModalProps {
    title: string,
    text?: string,
    confirmText: string,
    askReason?: boolean,       // shows a reason box that must be filled in
    maxLength?: number,        // longest reason the backend accepts
    good?: boolean,            // a green button, for an action like "Approve"
    sending?: boolean,
    error?: string,
    onConfirm: (reason: string) => void,
    onClose: () => void,
}


// Asks before an important action. Use it in place of window.confirm and window.prompt.
export default function ConfirmModal({ title, text, confirmText, askReason, maxLength, good, sending, error, onConfirm, onClose }: ConfirmModalProps) {

    let [reason, setReason] = useState<string>("")
    let [reasonError, setReasonError] = useState<string>("")

    return (
        <Modal title={title} subtitle={text} onClose={onClose}>
            <form onSubmit={(e) => {
                e.preventDefault()

                if (askReason && reason.trim().length == 0) {
                    setReasonError("Please write a reason")
                    return
                }

                onConfirm(reason.trim())
            }}>
                <Message error={error} />

                {
                    (askReason) ? (
                        <div className="mt-4">
                            <label className="label" htmlFor="confirm-reason">Reason</label>
                            <textarea id="confirm-reason" className="input w-full" rows={3} maxLength={maxLength ?? 500} placeholder="Write the reason" value={reason} onChange={(e) => { setReason(e.target.value); setReasonError("") }}></textarea>
                            <span className="error-text" role="alert">{reasonError}</span>
                        </div>
                    ) : (<></>)
                }

                <div className="flex flex-wrap justify-end gap-3 mt-6">
                    <button type="button" className="btn btn-white" onClick={onClose}>Cancel</button>
                    <button type="submit" className={(good) ? "btn btn-primary" : "btn btn-danger"} disabled={sending}>{(sending) ? "Please wait..." : confirmText}</button>
                </div>
            </form>
        </Modal>
    )
}
