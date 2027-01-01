"use client"

import Link from "next/link"
import { Refund } from "@/lib/types"
import StatusBadge from "@/components/StatusBadge"
import ListState from "@/components/ListState"
import useFetch from "@/hooks/useFetch"


export default function MyRefundsPage() {

    // the refunds route needs the user's id, which the profile route returns
    const profile = useFetch<{ user: { userId: number } }>("/users/profile")
    const list = useFetch<Refund[]>((profile.data) ? "/refunds/user/" + profile.data.user.userId : null)
    const refunds = list.data ?? []


    return (
        <div>
            <ListState loading={profile.loading || list.loading} error={profile.error || list.error} count={refunds.length} emptyText="No refund requests yet."
                onRetry={(profile.error) ? profile.reload : list.reload} />

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {
                    refunds.map((r) => (
                        <div key={r.refund_id} data-item={r.refund_id} className="card p-5">
                            <div className="flex justify-between items-center">
                                <Link href={"/customer/refunds/" + r.refund_id} className="link">Refund #{r.refund_id}</Link>
                                <StatusBadge status={r.refund_status} />
                            </div>
                            <p className="text-lg font-semibold mt-1">৳{r.refund_amount}</p>
                            <p className="text-sm">Order <Link href={"/customer/orders/" + r.order_id} className="link">#{r.order_id}</Link></p>
                            <p className="text-sm text-muted mt-1 break-words">Reason: {r.reason}</p>
                            {(r.admin_note) ? (<p className="text-sm text-muted break-words">Admin note: {r.admin_note}</p>) : (<></>)}
                            <p className="text-xs text-muted mt-1">Requested {new Date(r.requested_at).toLocaleString()}</p>
                        </div>
                    ))
                }
            </div>
        </div>
    )
}
