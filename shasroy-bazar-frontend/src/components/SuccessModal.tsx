"use client"

import Modal from "@/components/Modal"

interface SuccessModalProps {
    title: string,
    text: string,
    rows: { label: string, value: string }[],
    onClose: () => void,
    children: React.ReactNode,
}


// The pop-up after something important worked, like a placed order or a payment.
// The children are the buttons. Small messages use showToast instead.
export default function SuccessModal({ title, text, rows, onClose, children }: SuccessModalProps) {
    return (
        <Modal title={title} subtitle={text} success={true} onClose={onClose}>
            <dl className="rounded-xl bg-mint-soft border border-mint-line px-4 my-5">
                {
                    rows.map((r) => (
                        <div key={r.label} className="flex justify-between gap-4 border-b border-mint-line last:border-0 py-3">
                            <dt className="text-muted">{r.label}</dt>
                            <dd className="font-bold text-right">{r.value}</dd>
                        </div>
                    ))
                }
            </dl>
            <div className="flex flex-col gap-2.5">{children}</div>
        </Modal>
    )
}
