"use client"

import { useEffect, useState } from "react"
import axios from "axios"
import { useSearchParams } from "next/navigation"
import { API_URL, authHeader, getErrorMessage } from "@/lib/api"
import { Order } from "@/lib/types"
import StatusBadge from "@/components/StatusBadge"
import Message from "@/components/Message"
import OrderSteps from "@/components/OrderSteps"


// Which status a merchant can move an order to, from its current status (same rules as the backend)
const nextStatuses: Record<string, string[]> = {
    "Pending Payment": ["Cancelled"],
    "Confirmed": ["Preparing", "Cancelled"],
    "Preparing": ["Ready for Pickup", "Cancelled"],
    "Ready for Pickup": ["No Show", "Cancelled"],
}


// The five tiles at the top of the page
const groups: { label: string, statuses: string[] }[] = [
    { label: "New", statuses: ["Pending Payment"] },
    { label: "Confirmed", statuses: ["Confirmed", "Preparing"] },
    { label: "Ready for pickup", statuses: ["Ready for Pickup"] },
    { label: "Completed", statuses: ["Picked Up"] },
    { label: "Cancelled", statuses: ["Cancelled", "No Show"] },
]


export default function MerchantOrdersPage() {

    // the order that a notification asks for; it can be behind another tile
    const itemId = Number(useSearchParams().get("item"))

    let [orders, setOrders] = useState<Order[]>([])
    let [group, setGroup] = useState<string>("Confirmed")
    let [selectedId, setSelectedId] = useState<number>(0)
    let [codes, setCodes] = useState<Record<number, string>>({})
    let [reload, setReload] = useState<number>(0)
    let [success, setSuccess] = useState<string>("")
    let [error, setError] = useState<string>("")

    useEffect(() => {
        async function loadData() {
            try {
                const res = await axios.get<Order[]>(API_URL + "/orders/merchant/my", authHeader())
                setOrders(res.data)
            }
            catch (err) {
                setError(getErrorMessage(err))
            }
        }

        loadData()
    }, [reload])

    async function changeStatus(orderId: number, status: string) {
        setSuccess("")
        setError("")

        try {
            await axios.patch(API_URL + "/orders/update-status/" + orderId, { order_status: status }, authHeader())
            setSuccess("Order #" + orderId + " is now " + status + ".")
            setGroup(groups.find((g) => g.statuses.includes(status))?.label ?? group)
            setSelectedId(orderId)
            setReload(reload + 1)
        }
        catch (err) {
            setError(getErrorMessage(err))
        }
    }

    async function confirmPickup(orderId: number) {
        setSuccess("")
        setError("")

        const code = codes[orderId] ?? ""

        if (!/^\d{6}$/.test(code)) {
            setError("The pickup code must be exactly 6 digits.")
            return
        }

        try {
            await axios.post(API_URL + "/orders/" + orderId + "/confirm-pickup", { pickup_code: code }, authHeader())
            setSuccess("Pickup confirmed for order #" + orderId + ".")
            setGroup("Completed")
            setSelectedId(orderId)
            setReload(reload + 1)
        }
        catch (err) {
            setError(getErrorMessage(err))
        }
    }

    const statuses = groups.find((g) => g.label == group)?.statuses ?? []
    const shown = orders.filter((o) => statuses.includes(o.order_status))
    const asked = orders.find((o) => o.order_id == itemId)
    const selected = shown.find((o) => o.order_id == selectedId) ?? shown[0]


    return (
        <div>
            <Message success={success} error={error} />

            {
                (asked) ? (
                    <button hidden data-item-open={asked.order_id} onClick={() => {
                        setGroup(groups.find((g) => g.statuses.includes(asked.order_status))?.label ?? group)
                        setSelectedId(asked.order_id)
                    }}>Open order</button>
                ) : (<></>)
            }

            <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-5 gap-4 mb-6">
                {
                    groups.map((g) => (
                        <button key={g.label} onClick={() => { setGroup(g.label); setSelectedId(0) }}
                            className={(g.label == group)
                                ? "text-left rounded-2xl border-2 border-primary bg-mint px-5 py-4 cursor-pointer"
                                : "text-left rounded-2xl border border-line bg-surface px-5 py-4 hover:border-primary cursor-pointer"}>
                            <span className={(g.label == group) ? "block text-[13px] font-semibold text-primary" : "block text-[13px] font-semibold text-muted"}>{g.label}</span>
                            <span className="block text-[28px] font-bold leading-tight">{orders.filter((o) => g.statuses.includes(o.order_status)).length}</span>
                        </button>
                    ))
                }
            </div>

            <div className="grid grid-cols-1 xl:grid-cols-[1fr_440px] gap-6 items-start">
                <div className="table-box">
                    <h2 className="text-xl font-bold px-6 py-5">{group} orders</h2>
                    <table className="table">
                        <thead>
                            <tr><th>Order</th><th>Customer</th><th>Items</th><th>Total</th><th>Placed</th><th>Status</th></tr>
                        </thead>
                        <tbody>
                            {
                                shown.map((o) => (
                                    <tr key={o.order_id} data-item={o.order_id} className={(o.order_id == selected?.order_id) ? "row-active cursor-pointer" : "cursor-pointer hover:bg-mint-soft"} onClick={() => setSelectedId(o.order_id)}>
                                        <td><button className="font-semibold py-2 cursor-pointer">#{o.order_id}</button></td>
                                        <td>Customer #{o.user_id}</td>
                                        <td>{o.items.length}</td>
                                        <td className="font-semibold">Tk {o.total_amount}</td>
                                        <td className="text-muted">{new Date(o.order_created_at).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}</td>
                                        <td><StatusBadge status={o.order_status} /></td>
                                    </tr>
                                ))
                            }
                        </tbody>
                    </table>
                    {(shown.length == 0) ? (<p className="text-muted p-6">No orders here.</p>) : (<></>)}
                </div>

                {
                    (selected) ? (
                        <div className="card p-6">
                            <div className="flex items-center justify-between">
                                <h2 className="text-xl font-bold">Order #{selected.order_id}</h2>
                                <StatusBadge status={selected.order_status} />
                            </div>
                            <p className="text-muted mt-1 mb-4">Customer #{selected.user_id} · placed {new Date(selected.order_created_at).toLocaleString()}</p>

                            <div className="rounded-xl border border-line mb-4">
                                {
                                    selected.items.map((item) => (
                                        <div key={item.item_id} className="flex justify-between border-b border-line px-4 py-2.5">
                                            <span>{item.item_name} × {item.quantity}</span>
                                            <span>Tk {(item.quantity * Number(item.unit_price)).toFixed(2)}</span>
                                        </div>
                                    ))
                                }
                                <div className="flex justify-between px-4 py-3 text-[15px] font-semibold">
                                    <span>Total</span>
                                    <span>Tk {selected.total_amount}</span>
                                </div>
                            </div>

                            {
                                (selected.order_status == "Cancelled" || selected.order_status == "No Show") ? (<></>) : (<OrderSteps status={selected.order_status} />)
                            }

                            {
                                (selected.order_status == "Ready for Pickup") ? (
                                    <div className="mt-5">
                                        <p className="rounded-xl bg-gold-tint border border-gold-line text-gold-text font-medium p-4 mb-4">Ask the customer for their 6-digit pickup code.</p>
                                        <label className="label">Verify pickup code</label>
                                        <input className="input w-full" type="text" maxLength={6} placeholder="6-digit code from customer" value={codes[selected.order_id] ?? ""} onChange={(e) => {
                                            setCodes({ ...codes, [selected.order_id]: e.target.value })
                                        }}></input>
                                        <button className="btn btn-primary w-full mt-3" onClick={() => confirmPickup(selected.order_id)}>Confirm handover</button>
                                    </div>
                                ) : (<></>)
                            }

                            <div className="flex flex-wrap gap-3 mt-5">
                                {
                                    [...(nextStatuses[selected.order_status] ?? [])].reverse().map((s) => (
                                        <button key={s} className={(s == "Cancelled" || s == "No Show") ? "btn btn-danger" : "btn btn-primary"}
                                            onClick={() => changeStatus(selected.order_id, s)}>
                                            {(s == "Cancelled") ? "Cancel order" : "Mark " + s}
                                        </button>
                                    ))
                                }
                            </div>
                        </div>
                    ) : (<></>)
                }
            </div>
        </div>
    )
}
