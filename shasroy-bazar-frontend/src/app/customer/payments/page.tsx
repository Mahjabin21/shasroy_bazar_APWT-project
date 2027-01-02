"use client"

import Link from "next/link"
import { Payment } from "@/lib/types"
import StatusBadge from "@/components/StatusBadge"
import ListState from "@/components/ListState"
import Pagination from "@/components/Pagination"
import useFetch from "@/hooks/useFetch"
import usePages from "@/hooks/usePages"


export default function MyPaymentsPage() {

    const list = useFetch<{ payments: Payment[] }>("/payments/my-payments")
    const payments = list.data?.payments ?? []

    const { shown, page, totalPages, setPage } = usePages(payments, 10)


    return (
        <div>
            <div className="table-box">
                <table className="table">
                    <thead>
                        <tr><th>Payment</th><th>Order</th><th>Amount</th><th>Method</th><th>Status</th><th>Transaction ref</th><th>Date</th></tr>
                    </thead>
                    <tbody>
                        {
                            shown.map((p) => (
                                <tr key={p.payment_id}>
                                    <td>#{p.payment_id}</td>
                                    <td><Link href={"/customer/orders/" + p.order_id} className="link">#{p.order_id}</Link></td>
                                    <td>৳{p.amount}</td>
                                    <td>{p.payment_method}</td>
                                    <td><StatusBadge status={p.payment_status} /></td>
                                    <td className="text-xs">{p.provider_txn_id}</td>
                                    <td>{new Date(p.initiated_at).toLocaleString()}</td>
                                </tr>
                            ))
                        }
                    </tbody>
                </table>
            </div>

            {/* outside the table box, so the text and the buttons do not scroll sideways on a phone */}
            <ListState loading={list.loading} error={list.error} count={payments.length} emptyText="No payments yet." onRetry={list.reload} />
            <div className="flex justify-end mt-4"><Pagination page={page} totalPages={totalPages} onChange={setPage} /></div>
        </div>
    )
}
