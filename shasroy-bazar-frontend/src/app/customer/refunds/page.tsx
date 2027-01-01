"use client"

import { useEffect, useState } from "react"
import axios from "axios"
import Link from "next/link"
import { API_URL, authHeader, getErrorMessage } from "@/lib/api"
import { Refund } from "@/lib/types"
import StatusBadge from "@/components/StatusBadge"
import Message from "@/components/Message"


export default function MyRefundsPage() {

    let [refunds, setRefunds] = useState<Refund[]>([])
    let [loading, setLoading] = useState<boolean>(true)
    let [error, setError] = useState<string>("")

    useEffect(() => {
        async function loadData() {
            try {
                // the refunds route needs the user's id, which the profile route returns
                const profile = await axios.get<{ user: { userId: number } }>(API_URL + "/users/profile", authHeader())
                const res = await axios.get<Refund[]>(API_URL + "/refunds/user/" + profile.data.user.userId, authHeader())
                setRefunds(res.data)
            }
            catch (err) {
                setError(getErrorMessage(err))
            }
            finally {
                setLoading(false)
            }
        }

        loadData()
    }, [])


    return (
        <div>
            <Message error={error} />

            {
                (loading) ? (<p>Loading refunds...</p>) : (refunds.length == 0) ? (
                    <p className="text-muted">No refund requests yet.</p>
                ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        {
                            refunds.map((r) => (
                                <div key={r.refund_id} data-item={r.refund_id} className="card p-5">
                                    <div className="flex justify-between items-center">
                                        <p className="font-bold">Refund #{r.refund_id}</p>
                                        <StatusBadge status={r.refund_status} />
                                    </div>
                                    <p className="text-lg font-semibold mt-1">৳{r.refund_amount}</p>
                                    <p className="text-sm">Order <Link href={"/customer/orders/" + r.order_id} className="link">#{r.order_id}</Link></p>
                                    <p className="text-sm text-muted mt-1">Reason: {r.reason}</p>
                                    {(r.admin_note) ? (<p className="text-sm text-muted">Admin note: {r.admin_note}</p>) : (<></>)}
                                    <p className="text-xs text-muted mt-1">Requested {new Date(r.requested_at).toLocaleString()}</p>
                                </div>
                            ))
                        }
                    </div>
                )
            }
        </div>
    )
}
