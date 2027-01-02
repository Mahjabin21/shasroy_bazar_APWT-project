"use client"

import { useState } from "react"
import Link from "next/link"
import { Order } from "@/lib/types"
import StatusBadge from "@/components/StatusBadge"
import Tabs from "@/components/Tabs"
import ListState from "@/components/ListState"
import Pagination from "@/components/Pagination"
import useFetch from "@/hooks/useFetch"
import usePages from "@/hooks/usePages"


export default function MyOrdersPage() {

    let [tab, setTab] = useState<string>("All")

    const list = useFetch<Order[]>("/orders/my")
    const orders = list.data ?? []

    // which order statuses belong to each tab
    const groups: Record<string, string[]> = {
        "Pending payment": ["Pending Payment"],
        "Confirmed": ["Confirmed", "Preparing"],
        "Ready for pickup": ["Ready for Pickup"],
        "Picked up": ["Picked Up"],
        "Cancelled": ["Cancelled", "No Show"],
    }
    const found = orders.filter((o) => tab == "All" || groups[tab].includes(o.order_status))

    const { shown, page, totalPages, setPage } = usePages(found, 10)


    return (
        <div>
            <div className="mb-5"><Tabs options={["All", "Pending payment", "Confirmed", "Ready for pickup", "Picked up", "Cancelled"]} value={tab} onChange={(t) => { setTab(t); setPage(1) }} /></div>

            <div className="card p-5">
                <div className="flex items-center justify-between mb-2">
                    <h2 className="text-lg font-bold">Recent orders</h2>
                    {(list.data) ? (<span className="text-sm text-muted">{found.length} orders</span>) : (<></>)}
                </div>
                {
                    shown.map((o) => (
                        <div key={o.order_id} className="flex flex-col sm:flex-row sm:justify-between gap-3 border-b border-line last:border-0 sm:px-3 py-4">
                            <div>
                                <p className="text-lg font-bold">Order #{o.order_id}</p>
                                <p className="text-sm text-muted">{new Date(o.order_created_at).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })} • {o.items.length} item(s)</p>
                                <p className="text-sm text-muted">Pickup</p>
                            </div>
                            <div className="flex flex-col items-start sm:items-end gap-2">
                                <StatusBadge status={o.order_status} />
                                <p className="text-lg font-bold">৳{o.total_amount}</p>
                                <Link href={"/customer/orders/" + o.order_id} className="btn btn-mint">View order details →</Link>
                            </div>
                        </div>
                    ))
                }
                <ListState loading={list.loading} error={list.error} count={found.length} emptyText={(orders.length == 0) ? "You have not placed any orders yet." : "No orders here."} onRetry={list.reload} />
                <div className="flex justify-end mt-4"><Pagination page={page} totalPages={totalPages} onChange={setPage} /></div>
            </div>
        </div>
    )
}
