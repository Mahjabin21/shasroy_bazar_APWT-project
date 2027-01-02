"use client"

import Link from "next/link"
import { useParams } from "next/navigation"
import { Refund } from "@/lib/types"
import StatusBadge from "@/components/StatusBadge"
import ListState from "@/components/ListState"
import useFetch from "@/hooks/useFetch"


// what each status means for the customer
const meanings: Record<string, string> = {
    "Pending": "An administrator will check your request.",
    "Approved": "Your request is accepted. The money will be returned to you.",
    "Completed": "The money was returned to you.",
    "Rejected": "Your request was not accepted. You can send a new one from the order page.",
}


// One refund request of the customer. The backend refuses the refund of someone else.
export default function RefundDetails() {

    const params = useParams<{ id: string }>()
    const refundId = (/^\d+$/.test(params.id)) ? params.id : "0"

    const { data: refund, loading, error, reload } = useFetch<Refund>("/refunds/" + refundId)


    return (
        <div>
            <Link href="/customer/refunds" className="link">← Back to my refunds</Link>

            {
                (refund == undefined) ? (<ListState loading={loading} error={error} count={0} emptyText="This refund was not found." onRetry={reload} />) : (
                    <div className="card max-w-2xl mt-4">
                        <div className="card-band">
                            <h1 className="text-white">Refund #{refund.refund_id}</h1>
                            <StatusBadge status={refund.refund_status} />
                        </div>

                        <div className="p-5">
                            <p className="rounded-[10px] bg-mint text-primary font-medium p-4 mb-3">{meanings[refund.refund_status] ?? ""}</p>

                            <dl>
                                <div className="flex justify-between gap-4 border-b border-line py-3">
                                    <dt className="text-muted">Amount</dt>
                                    <dd className="font-bold">৳{refund.refund_amount}</dd>
                                </div>
                                <div className="flex justify-between gap-4 border-b border-line py-3">
                                    <dt className="text-muted">Order</dt>
                                    <dd><Link href={"/customer/orders/" + refund.order_id} className="link">Order #{refund.order_id}</Link></dd>
                                </div>
                                <div className="flex justify-between gap-4 border-b border-line py-3">
                                    <dt className="text-muted">Requested</dt>
                                    <dd className="text-right">{new Date(refund.requested_at).toLocaleString()}</dd>
                                </div>
                                {
                                    (refund.processed_at) ? (
                                        <div className="flex justify-between gap-4 border-b border-line py-3">
                                            <dt className="text-muted">Last change</dt>
                                            <dd className="text-right">{new Date(refund.processed_at).toLocaleString()}</dd>
                                        </div>
                                    ) : (<></>)
                                }
                                <div className="py-3">
                                    <dt className="text-muted">Your reason</dt>
                                    <dd className="break-words">{refund.reason}</dd>
                                </div>
                                {
                                    (refund.admin_note) ? (
                                        <div className="border-t border-line py-3">
                                            <dt className="text-muted">Answer from the administrator</dt>
                                            <dd className="break-words">{refund.admin_note}</dd>
                                        </div>
                                    ) : (<></>)
                                }
                            </dl>
                        </div>
                    </div>
                )
            }
        </div>
    )
}
