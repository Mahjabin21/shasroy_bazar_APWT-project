"use client"

import { useState } from "react"
import axios from "axios"
import { useSearchParams } from "next/navigation"
import { API_URL, authHeader } from "@/lib/api"
import { PickupForm, pickupRules } from "@/lib/formRules"
import { Order } from "@/lib/types"
import StatusBadge from "@/components/StatusBadge"
import Message from "@/components/Message"
import OrderSteps from "@/components/OrderSteps"
import ConfirmModal from "@/components/ConfirmModal"
import ListState from "@/components/ListState"
import { useToast } from "@/components/Toast"
import useFetch from "@/hooks/useFetch"
import useSend from "@/hooks/useSend"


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


// What the merchant should know before an order is closed. This cannot be undone
function warning(current: string, next: string): string {

    if (next == "No Show") {
        return "Only when the customer did not come. The stock goes back on sale and the customer cannot ask for a refund. This cannot be undone."
    }

    if (current == "Pending Payment") {
        return "The customer has not paid yet. The stock goes back on sale. This cannot be undone."
    }

    return "The customer has already paid and can ask for a refund. The stock goes back on sale. This cannot be undone."
}


export default function MerchantOrdersPage() {

    // the order that a notification asks for; it can be behind another tile
    const itemId = Number(useSearchParams().get("item"))

    const showToast = useToast()
    const { sending, error, send, clearError } = useSend()

    const list = useFetch<Order[]>("/orders/merchant/my")
    const orders = list.data ?? []

    let [group, setGroup] = useState<string>("Confirmed")
    let [selectedId, setSelectedId] = useState<number>(0)
    let [codes, setCodes] = useState<Record<number, string>>({})
    let [codeError, setCodeError] = useState<string>("")

    // the order and its next status, while the page asks if the merchant is sure
    let [asking, setAsking] = useState<{ order: Order, status: string } | null>(null)

    function openOrder(orderId: number) {
        setSelectedId(orderId)
        setCodeError("")
        clearError()
    }

    async function changeStatus(orderId: number, status: string) {
        // keep this order: the first order of the list can be another one after a reload
        openOrder(orderId)
        const ok = await send(() => axios.patch(API_URL + "/orders/update-status/" + orderId, { order_status: status }, authHeader()))

        if (ok) {
            showToast("Order #" + orderId + " is now " + status + ".")
            setAsking(null)
            setGroup(groups.find((g) => g.statuses.includes(status))?.label ?? group)
            openOrder(orderId)
        }

        // also after an error: the order may have changed since the page was opened
        list.reload()
    }

    function Validate(pickupForm: PickupForm): boolean {
        const result = pickupRules.safeParse(pickupForm)

        setCodeError(result.error?.issues[0].message ?? "")
        return result.success
    }

    async function confirmPickup(orderId: number) {
        openOrder(orderId)

        const pickupForm: PickupForm = { pickup_code: codes[orderId] ?? "" }

        if (!Validate(pickupForm)) {
            return
        }

        const ok = await send(() => axios.post(API_URL + "/orders/" + orderId + "/confirm-pickup", pickupForm, authHeader()))

        if (ok) {
            showToast("Pickup confirmed for order #" + orderId + ".")
            setGroup("Completed")
            openOrder(orderId)
        }

        list.reload()
    }

    const statuses = groups.find((g) => g.label == group)?.statuses ?? []
    const shown = orders.filter((o) => statuses.includes(o.order_status))
    const asked = orders.find((o) => o.order_id == itemId)
    // while the page asks if the merchant is sure, the error is shown in that window
    const pageError = (asking) ? "" : error

    // nothing picked yet: show the first one. A picked order that moved to another group is not replaced
    const selected = (selectedId == 0) ? shown[0] : shown.find((o) => o.order_id == selectedId)


    return (
        <div>
            {
                (asked) ? (
                    <button hidden data-item-open={asked.order_id} onClick={() => {
                        setGroup(groups.find((g) => g.statuses.includes(asked.order_status))?.label ?? group)
                        openOrder(asked.order_id)
                    }}>Open order</button>
                ) : (<></>)
            }

            <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-5 gap-4 mb-6">
                {
                    groups.map((g) => (
                        <button key={g.label} onClick={() => { setGroup(g.label); openOrder(0) }}
                            className={(g.label == group)
                                ? "text-left rounded-2xl border-2 border-primary bg-mint px-5 py-4 cursor-pointer"
                                : "text-left rounded-2xl border border-line bg-surface px-5 py-4 hover:border-primary cursor-pointer"}>
                            <span className={(g.label == group) ? "block text-sm font-semibold text-primary" : "block text-sm font-semibold text-muted"}>{g.label}</span>
                            <span className="block text-[28px] font-bold leading-tight">{(list.data) ? orders.filter((o) => g.statuses.includes(o.order_status)).length : "..."}</span>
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
                                    <tr key={o.order_id} data-item={o.order_id} className={(o.order_id == selected?.order_id) ? "row-active cursor-pointer" : "cursor-pointer hover:bg-mint-soft"} onClick={() => openOrder(o.order_id)}>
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
                    <ListState loading={list.loading} error={list.error} count={shown.length} emptyText="No orders here." onRetry={list.reload} />
                </div>

                <div>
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
                                    <div className="flex justify-between px-4 py-3 text-base font-semibold">
                                        <span>Total</span>
                                        <span>Tk {selected.total_amount}</span>
                                    </div>
                                </div>

                                {
                                    (selected.order_status == "Cancelled" || selected.order_status == "No Show") ? (<></>) : (<OrderSteps status={selected.order_status} />)
                                }

                                {
                                    (selected.order_status == "Ready for Pickup") ? (
                                        <form className="mt-5" onSubmit={(e) => { e.preventDefault(); confirmPickup(selected.order_id) }}>
                                            <p className="rounded-xl bg-gold-tint border border-gold-line text-gold-text font-medium p-4 mb-4">Ask the customer for their 6-digit pickup code.</p>
                                            <label className="label" htmlFor="pickup-code">Verify pickup code</label>
                                            {/* above the input, because on a phone the space under it is often off the screen */}
                                            <span className="error-text block mb-1.5" role="alert">{codeError || pageError}</span>
                                            <input id="pickup-code" className="input w-full" type="text" inputMode="numeric" autoComplete="off" maxLength={6} placeholder="6-digit code from customer" value={codes[selected.order_id] ?? ""} onChange={(e) => {
                                                setCodes({ ...codes, [selected.order_id]: e.target.value })
                                            }}></input>
                                            <button className="btn btn-primary w-full mt-3" type="submit" disabled={sending}>{(sending) ? "Please wait..." : "Confirm handover"}</button>
                                        </form>
                                    ) : (<></>)
                                }

                                <div className="flex flex-wrap gap-3 mt-5">
                                    {
                                        [...(nextStatuses[selected.order_status] ?? [])].reverse().map((s) => (
                                            <button key={s} className={(s == "Cancelled" || s == "No Show") ? "btn btn-danger" : "btn btn-primary"} disabled={sending}
                                                onClick={() => {
                                                    if (s == "Cancelled" || s == "No Show") {
                                                        clearError()
                                                        setAsking({ order: selected, status: s })
                                                    }
                                                    else {
                                                        changeStatus(selected.order_id, s)
                                                    }
                                                }}>
                                                {(s == "Cancelled") ? "Cancel order" : "Mark " + s}
                                            </button>
                                        ))
                                    }
                                </div>
                            </div>
                        ) : (<></>)
                    }

                    {/* outside the card, so it stays when the order moves to another group */}
                    <Message error={(selected?.order_status == "Ready for Pickup") ? "" : pageError} />
                </div>
            </div>

            {
                (asking) ? (
                    <ConfirmModal title={((asking.status == "Cancelled") ? "Cancel order #" : "Mark No Show: order #") + asking.order.order_id + "?"} text={warning(asking.order.order_status, asking.status)}
                        confirmText={(asking.status == "Cancelled") ? "Yes, cancel order" : "Yes, mark No Show"} sending={sending} error={error}
                        onConfirm={() => changeStatus(asking.order.order_id, asking.status)} onClose={() => { setAsking(null); clearError() }} />
                ) : (<></>)
            }
        </div>
    )
}
