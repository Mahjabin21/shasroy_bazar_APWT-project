"use client"

import { useState } from "react"
import { Payment } from "@/lib/types"
import StatusBadge from "@/components/StatusBadge"
import ListState from "@/components/ListState"
import Pagination from "@/components/Pagination"
import useFetch from "@/hooks/useFetch"
import usePages from "@/hooks/usePages"
import Bars from "@/components/Bars"
import PieChart from "@/components/PieChart"

export type AdminPayment = Payment & {
    user_id: number,
}

export type Channel = {
    paymentMethod: string,
    integrationStatus: string,
    orderPayments: { total: number, success: number, failed: number, refunded: number, pending: number, under_review: number, cancelled: number, needs_refund: number },
    advertisingPayments: { total: number, success: number, failed: number },
    successRate: number | null,
    lastTransactionAt: string | null,
}


export default function AdminPaymentsPage() {

    let [status, setStatus] = useState<string>("")
    let [method, setMethod] = useState<string>("")

    const params: Record<string, string> = {}
    if (status) params.status = status
    if (method) params.method = method

    const list = useFetch<{ payments: AdminPayment[] }>("/administrator/payments", params)
    const channelList = useFetch<{ note: string, channels: Channel[] }>("/administrator/payments/channels")

    const payments = list.data?.payments ?? []
    const channels = channelList.data?.channels ?? []
    const { shown, page, totalPages, setPage } = usePages(payments, 20)

    const needsRefund = channels.reduce((sum, c) => sum + c.orderPayments.needs_refund, 0)


    return (
        <div>
            <p className="text-muted mb-6">{channelList.data?.note}</p>

            <ListState loading={channelList.loading} error={channelList.error} count={channels.length} emptyText="No payment channels." onRetry={channelList.reload} />

            {
                (needsRefund > 0) ? (
                    <div className="card p-5 mb-4 flex flex-wrap items-center justify-between gap-3">
                        <p><strong>{needsRefund}</strong> {(needsRefund == 1) ? "payment needs" : "payments need"} a refund. The customer paid, but the order could not be confirmed.</p>
                        <button type="button" className="btn btn-primary" onClick={() => {
                            setMethod("")
                            setStatus("Needs Refund")
                            setPage(1)
                            document.getElementById("order-payments")?.scrollIntoView()
                        }}>Show</button>
                    </div>
                ) : (<></>)
            }

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-4 mb-8">
                {
                    channels.map((c) => (
                        <div key={c.paymentMethod} className="card p-5">
                            <div className="flex justify-between items-center">
                                <p className="font-bold text-lg">{c.paymentMethod}</p>
                                <StatusBadge status={c.integrationStatus} />
                            </div>
                            <p className="text-3xl font-bold mt-1">{(c.successRate == null) ? "No payments" : c.successRate + "%"}</p>
                            <p className="text-sm text-muted">success rate</p>
                            <p className="text-sm mt-2">Orders: {c.orderPayments.total} ({c.orderPayments.success} ok, {c.orderPayments.failed} failed, {c.orderPayments.cancelled} cancelled, {c.orderPayments.refunded} refunded)</p>
                            <p className="text-sm">Ads: {c.advertisingPayments.total} ({c.advertisingPayments.success} ok)</p>
                        </div>
                    ))
                }
            </div>

            {
                (channels.length > 0) ? (
                    <div className="grid grid-cols-1 xl:grid-cols-2 gap-5 mb-8">
                        <Bars title="Payments by method" text="Order payment attempts" bars={channels.map((c) => ({ label: c.paymentMethod, value: c.orderPayments.total }))} />
                        <PieChart title="Payment results" counts={{
                            success: channels.reduce((sum, c) => sum + c.orderPayments.success, 0),
                            failed: channels.reduce((sum, c) => sum + c.orderPayments.failed, 0),
                            cancelled: channels.reduce((sum, c) => sum + c.orderPayments.cancelled, 0),
                            refunded: channels.reduce((sum, c) => sum + c.orderPayments.refunded, 0),
                            needs_refund: needsRefund,
                            pending: channels.reduce((sum, c) => sum + c.orderPayments.pending + c.orderPayments.under_review, 0),
                        }} />
                    </div>
                ) : (<></>)
            }

            <div id="order-payments" className="flex flex-wrap items-center gap-3 mb-3">
                <h2 className="text-xl font-bold">Order payments ({payments.length})</h2>
                <select className="input ml-auto" aria-label="Payment status" value={status} onChange={(e) => { setStatus(e.target.value); setPage(1) }}>
                    <option value="">All statuses</option>
                    <option value="Success">Success</option>
                    <option value="Failed">Failed</option>
                    <option value="Refunded">Refunded</option>
                    <option value="Needs Refund">Needs refund</option>
                    <option value="Cancelled">Cancelled</option>
                    <option value="Pending">Pending</option>
                    <option value="Under Review">Under review</option>
                </select>
                <select className="input" aria-label="Payment method" value={method} onChange={(e) => { setMethod(e.target.value); setPage(1) }}>
                    <option value="">All methods</option>
                    <option>SSLCommerz</option>
                    <option>bKash</option>
                    <option>Nagad</option>
                    <option>Card</option>
                    <option>Bank Transfer</option>
                </select>
            </div>

            <div className="table-box">
                <table className="table">
                    <thead>
                        <tr><th>Payment</th><th>Order</th><th>Customer</th><th>Amount</th><th>Method</th><th>Status</th><th>Transaction ref</th><th>Date</th></tr>
                    </thead>
                    <tbody>
                        {
                            shown.map((p) => (
                                <tr key={p.payment_id}>
                                    <td>#{p.payment_id}</td>
                                    <td>#{p.order_id}</td>
                                    <td>#{p.user_id}</td>
                                    <td>Tk {p.amount}</td>
                                    <td>{p.payment_method}</td>
                                    <td><StatusBadge status={p.payment_status} /></td>
                                    <td className="text-xs">{p.provider_txn_id}</td>
                                    <td>{new Date(p.initiated_at).toLocaleString()}</td>
                                </tr>
                            ))
                        }
                    </tbody>
                </table>
                <ListState loading={list.loading} error={list.error} count={payments.length} emptyText="No payments match." onRetry={list.reload} />
                <div className="flex flex-wrap items-center justify-between gap-3 px-6 py-4">
                    <p className="text-muted">Showing {shown.length} of {payments.length}</p>
                    <Pagination page={page} totalPages={totalPages} onChange={setPage} />
                </div>
            </div>
        </div>
    )
}
