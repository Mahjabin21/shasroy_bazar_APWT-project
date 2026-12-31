"use client"

import { useEffect, useState } from "react"
import axios from "axios"
import { API_URL, authHeader, getErrorMessage } from "@/lib/api"
import { Refund } from "@/lib/types"
import StatusBadge from "@/components/StatusBadge"
import Message from "@/components/Message"


export default function AdminRefundsPage() {

    let [refunds, setRefunds] = useState<Refund[]>([])
    let [notes, setNotes] = useState<Record<number, string>>({})
    let [reload, setReload] = useState<number>(0)
    let [success, setSuccess] = useState<string>("")
    let [error, setError] = useState<string>("")

    useEffect(() => {
        async function loadData() {
            try {
                const res = await axios.get<Refund[]>(API_URL + "/refunds", authHeader())
                setRefunds(res.data)
            }
            catch (err) {
                setError(getErrorMessage(err))
            }
        }

        loadData()
    }, [reload])

    // action is "approve", "reject" or "complete"
    async function process(refundId: number, action: string) {
        setSuccess("")
        setError("")

        const note = (notes[refundId] ?? "").trim()
        const body = (note) ? { admin_note: note } : {}

        try {
            await axios.patch(API_URL + "/refunds/" + action + "/" + refundId, body, authHeader())
            setSuccess("Refund #" + refundId + " updated.")
            setReload(reload + 1)
        }
        catch (err) {
            setError(getErrorMessage(err))
        }
    }


    return (
        <div>
            <p className="text-muted mb-6">Pending → Approved → Completed (money returned), or Pending → Rejected.</p>

            <Message success={success} error={error} />

            {
                (refunds.length == 0) ? (<p className="text-muted">No refund requests.</p>) : (<></>)
            }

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
                            <p className="text-sm mt-1">Reason: {r.reason}</p>
                            {(r.admin_note) ? (<p className="text-sm text-muted">Admin note: {r.admin_note}</p>) : (<></>)}

                            {
                                (r.refund_status == "Pending" || r.refund_status == "Approved") ? (
                                    <div className="mt-3">
                                        <input className="input w-full" type="text" placeholder="Admin note (optional)" value={notes[r.refund_id] ?? ""} onChange={(e) => {
                                            setNotes({ ...notes, [r.refund_id]: e.target.value })
                                        }}></input>

                                        <div className="flex gap-2 mt-2">
                                            {
                                                (r.refund_status == "Pending") ? (
                                                    <>
                                                        <button className="btn btn-primary" onClick={() => process(r.refund_id, "approve")}>Approve</button>
                                                        <button className="btn btn-danger" onClick={() => process(r.refund_id, "reject")}>Reject</button>
                                                    </>
                                                ) : (
                                                    <button className="btn btn-primary" onClick={() => process(r.refund_id, "complete")}>Mark money returned</button>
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
