"use client"

import { useEffect, useState } from "react"
import axios from "axios"
import { API_URL, authHeader, getErrorMessage } from "@/lib/api"
import { Order } from "@/lib/types"
import StatusBadge from "@/components/StatusBadge"
import Message from "@/components/Message"


export default function AdminOrdersPage() {

    let [orders, setOrders] = useState<Order[]>([])
    let [status, setStatus] = useState<string>("")
    let [reload, setReload] = useState<number>(0)
    let [success, setSuccess] = useState<string>("")
    let [error, setError] = useState<string>("")

    useEffect(() => {
        async function loadData() {
            try {
                const res = await axios.get<Order[]>(API_URL + "/orders", authHeader())
                setOrders(res.data)
            }
            catch (err) {
                setError(getErrorMessage(err))
            }
        }

        loadData()
    }, [reload])

    async function releaseReservations() {
        setSuccess("")
        setError("")

        try {
            const res = await axios.post<{ checked: number, released: number }>(API_URL + "/orders/release-expired-reservations", {}, authHeader())
            setSuccess("Checked " + res.data.checked + " unpaid orders, released stock for " + res.data.released + ".")
            setReload(reload + 1)
        }
        catch (err) {
            setError(getErrorMessage(err))
        }
    }

    const statuses = Array.from(new Set(orders.map((o) => o.order_status)))
    const shown = (status) ? orders.filter((o) => o.order_status == status) : orders


    return (
        <div>
            <div className="flex flex-wrap items-center gap-3 mb-4">
                <select className="input ml-auto" value={status} onChange={(e) => setStatus(e.target.value)}>
                    <option value="">All statuses</option>
                    {statuses.map((s) => (<option key={s} value={s}>{s}</option>))}
                </select>
                <button className="btn btn-mint" onClick={releaseReservations}>
                    Release expired reservations
                </button>
            </div>

            <Message success={success} error={error} />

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
            </div>
        </div>
    )
}
