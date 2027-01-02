"use client"

import { useState } from "react"
import axios from "axios"
import { API_URL, authHeader } from "@/lib/api"
import { RefundNoteForm, refundNoteRules } from "@/lib/formRules"
import { Refund } from "@/lib/types"
import StatusBadge from "@/components/StatusBadge"
import Message from "@/components/Message"
import ListState from "@/components/ListState"
import ConfirmModal from "@/components/ConfirmModal"
import { useToast } from "@/components/Toast"
import useFetch from "@/hooks/useFetch"
import useSend from "@/hooks/useSend"


export default function AdminRefundsPage() {

    const showToast = useToast()
    const { sending, error, send, clearError } = useSend()

    let [notes, setNotes] = useState<Record<number, string>>({})
    let [noteError, setNoteError] = useState<string>("")

    // the refund and the action, while the page asks if the admin is sure
    let [asking, setAsking] = useState<{ refund: Refund, action: "reject" | "complete" } | null>(null)

    const list = useFetch<Refund[]>("/refunds")
    const refunds = list.data ?? []

    function Validate(noteForm: RefundNoteForm): boolean {
        const result = refundNoteRules.safeParse(noteForm)

        setNoteError(result.error?.issues[0].message ?? "")
        return result.success
    }

    function closeErrors() {
        setNoteError("")
        clearError()
    }

    async function process(refundId: number, action: "approve" | "reject" | "complete", note: string) {
        if (!Validate({ admin_note: note })) {
            return
        }

        const body = (note) ? { admin_note: note } : {}
        const ok = await send(() => axios.patch(API_URL + "/refunds/" + action + "/" + refundId, body, authHeader()))

        if (ok) {
            showToast("Refund #" + refundId + " updated.")
            setAsking(null)
            setNotes({ ...notes, [refundId]: "" })
        }

        // also after an error: another admin may have decided since the page was opened
        list.reload()
    }


    return (
        <div>
            <p className="text-muted mb-6">Pending → Approved → Completed (money returned), or Pending → Rejected.</p>

            <Message error={(asking) ? "" : noteError || error} />

            {
                (asking && asking.action == "reject") ? (
                    <ConfirmModal title={"Reject refund #" + asking.refund.refund_id + "?"} text="The customer sees your reason. This cannot be undone."
                        confirmText="Reject refund" askReason sending={sending} error={noteError || error}
                        onConfirm={(reason) => process(asking.refund.refund_id, "reject", reason)}
                        onClose={() => { setAsking(null); closeErrors() }} />
                ) : (<></>)
            }

            {
                (asking && asking.action == "complete") ? (
                    <ConfirmModal title={"Tk " + asking.refund.refund_amount + " returned for refund #" + asking.refund.refund_id + "?"} text="Confirm only after the customer has the money back. The payment is marked as refunded. This cannot be undone."
                        confirmText="Yes, money returned" sending={sending} error={noteError || error}
                        onConfirm={() => process(asking.refund.refund_id, "complete", (notes[asking.refund.refund_id] ?? "").trim())}
                        onClose={() => { setAsking(null); closeErrors() }} />
                ) : (<></>)
            }

            <ListState loading={list.loading} error={list.error} count={refunds.length} emptyText="No refund requests." onRetry={list.reload} />

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {
                    refunds.map((r) => (
                        <div key={r.refund_id} data-item={r.refund_id} className="card p-5">
                            <div className="flex justify-between items-center">
                                <p className="font-bold">Refund #{r.refund_id} · Order #{r.order_id}</p>
                                <StatusBadge status={r.refund_status} />
                            </div>
                            <p className="text-lg font-semibold mt-1">Tk {r.refund_amount}</p>
                            <p className="text-sm text-muted">Customer #{r.user_id} · requested {new Date(r.requested_at).toLocaleString()}</p>
                            <p className="text-sm mt-1 break-words">Reason: {r.reason}</p>
                            {(r.admin_note) ? (<p className="text-sm text-muted break-words">Admin note: {r.admin_note}</p>) : (<></>)}

                            {
                                (r.refund_status == "Pending" || r.refund_status == "Approved") ? (
                                    <div className="mt-3">
                                        <input className="input w-full" type="text" maxLength={500} aria-label={"Admin note for refund #" + r.refund_id} placeholder="Admin note (optional)" value={notes[r.refund_id] ?? ""} onChange={(e) => {
                                            setNotes({ ...notes, [r.refund_id]: e.target.value })
                                        }}></input>

                                        <div className="flex gap-2 mt-2">
                                            {
                                                (r.refund_status == "Pending") ? (
                                                    <>
                                                        <button className="btn btn-primary" disabled={sending} onClick={() => process(r.refund_id, "approve", (notes[r.refund_id] ?? "").trim())}>Approve</button>
                                                        <button className="btn btn-danger" disabled={sending} onClick={() => { closeErrors(); setAsking({ refund: r, action: "reject" }) }}>Reject</button>
                                                    </>
                                                ) : (
                                                    <button className="btn btn-primary" disabled={sending} onClick={() => { closeErrors(); setAsking({ refund: r, action: "complete" }) }}>Mark money returned</button>
                                                )
                                            }
                                        </div>
                                    </div>
                                ) : (<></>)
                            }
                        </div>
                    ))
                }
            </div>
        </div>
    )
}
