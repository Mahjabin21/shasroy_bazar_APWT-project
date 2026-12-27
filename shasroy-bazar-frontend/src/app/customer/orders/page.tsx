"use client"

import { useEffect, useState } from "react"
import axios from "axios"
import Link from "next/link"
import { API_URL, authHeader, getErrorMessage } from "@/lib/api"
import { Order } from "@/lib/types"
import StatusBadge from "@/components/StatusBadge"
import Tabs from "@/components/Tabs"
import Message from "@/components/Message"


export default function MyOrdersPage() {

    let [orders, setOrders] = useState<Order[]>([])
    let [tab, setTab] = useState<string>("All")
    let [loading, setLoading] = useState<boolean>(true)
    let [error, setError] = useState<string>("")

    useEffect(() => {
        async function loadData() {
            try {
                const res = await axios.get<Order[]>(API_URL + "/orders/my", authHeader())
                setOrders(res.data)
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

    // which order statuses belong to each tab
    const groups: Record<string, string[]> = {
        "Pending payment": ["Pending Payment"],
        "Confirmed": ["Confirmed", "Preparing"],
        "Ready for pickup": ["Ready for Pickup"],
        "Picked up": ["Picked Up"],
        "Cancelled": ["Cancelled", "No Show"],
    }
    const shown = orders.filter((o) => tab == "All" || groups[tab].includes(o.order_status))


    return (
        <div>

            <Message error={error} />

            <div className="mb-5"><Tabs options={["All", "Pending payment", "Confirmed", "Ready for pickup", "Picked up", "Cancelled"]} value={tab} onChange={setTab} /></div>

            {
                (loading) ? (<p>Loading orders...</p>) : (orders.length == 0) ? (
                    <p className="text-muted">You have not placed any orders yet.</p>
                ) : (
                    <div className="card p-5">
                        <div className="flex items-center justify-between mb-2">
                            <h2 className="text-lg font-bold">Recent orders</h2>
                            <span className="text-[13px] text-muted">{shown.length} orders</span>
                        </div>
                        {(shown.length == 0) ? (<p className="text-muted">No orders here.</p>) : (<></>)}
                        {
                            shown.map((o) => (
                                <div key={o.order_id} className="flex justify-between gap-4 border-b border-line last:border-0 px-3 py-4">
                                    <div>
                                        <p className="text-lg font-bold">Order #{o.order_id}</p>
                                        <p className="text-[13px] text-muted">{new Date(o.order_created_at).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })} • {o.items.length} item(s)</p>
                                        <p className="text-[13px] text-muted">Pickup</p>
                                    </div>
                                    <div className="flex flex-col items-end gap-2">
                                        <StatusBadge status={o.order_status} />
                                        <p className="text-lg font-bold">৳{o.total_amount}</p>
                                        <Link href={"/customer/orders/" + o.order_id} className="btn btn-mint">View order details →</Link>
                                    </div>
                                </div>
                            ))
                        }
                    </div>
                )
            }
        </div>
    )
}
