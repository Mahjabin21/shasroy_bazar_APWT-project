"use client"

import { useState } from "react"
import axios from "axios"
import { API_URL, authHeader } from "@/lib/api"
import { Order } from "@/lib/types"
import StatusBadge from "@/components/StatusBadge"
import Message from "@/components/Message"
import ListState from "@/components/ListState"
import Pagination from "@/components/Pagination"
import { useToast } from "@/components/Toast"
import useFetch from "@/hooks/useFetch"
import useSend from "@/hooks/useSend"
import usePages from "@/hooks/usePages"


export default function AdminOrdersPage() {

    const showToast = useToast()
    const { sending, error, send } = useSend()

    let [status, setStatus] = useState<string>("")

    const list = useFetch<Order[]>("/orders")
    const orders = list.data ?? []

    async function releaseReservations() {
        await send(async () => {
            const res = await axios.post<{ checked: number, released: number }>(API_URL + "/orders/release-expired-reservations", {}, authHeader())
            showToast((res.data.released == 0) ? "No expired reservations." : "Released the stock of " + res.data.released + " unpaid order(s).")
            list.reload()
        })
    }

    const statuses = Array.from(new Set(orders.map((o) => o.order_status)))
    const found = (status) ? orders.filter((o) => o.order_status == status) : orders

    const { shown, page, totalPages, setPage } = usePages(found, 20)


    return (
        <div>
            <div className="flex flex-wrap items-center gap-3 mb-4">
                <select className="input ml-auto" aria-label="Order status" value={status} onChange={(e) => { setStatus(e.target.value); setPage(1) }}>
                    <option value="">All statuses</option>
                    {statuses.map((s) => (<option key={s} value={s}>{s}</option>))}
                </select>
                <button className="btn btn-mint" disabled={sending} onClick={releaseReservations}>
                    {(sending) ? "Please wait..." : "Release expired reservations"}
                </button>
            </div>

            <Message error={error} />

            <div className="table-box">
                <table className="table">
                    <thead>
                        <tr><th>Order</th><th>Customer</th><th>Zone</th><th>Items</th><th>Total</th><th>Status</th><th>Placed</th><th>Handed over</th></tr>
                    </thead>
                    <tbody>
                        {
                            shown.map((o) => (
                                <tr key={o.order_id}>
                                    <td className="font-semibold">#{o.order_id}</td>
                                    <td>#{o.user_id}</td>
                                    <td>#{o.zone_id}</td>
                                    <td>{o.items.map((item) => item.item_name + " × " + item.quantity).join(", ")}</td>
                                    <td>Tk {o.total_amount}</td>
                                    <td><StatusBadge status={o.order_status} /></td>
                                    <td>{new Date(o.order_created_at).toLocaleString()}</td>
                                    <td>{(o.merchant_handover_at) ? new Date(o.merchant_handover_at).toLocaleString() : "-"}</td>
                                </tr>
                            ))
                        }
                    </tbody>
                </table>
                <ListState loading={list.loading} error={list.error} count={found.length} emptyText="No orders yet." onRetry={list.reload} />
                <div className="flex flex-wrap items-center justify-between gap-3 px-6 py-4">
                    <p className="text-muted">Showing {shown.length} of {found.length}</p>
                    <Pagination page={page} totalPages={totalPages} onChange={setPage} />
                </div>
            </div>
        </div>
    )
}
