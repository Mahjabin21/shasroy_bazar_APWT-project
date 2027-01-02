"use client"

import { useState } from "react"
import axios from "axios"
import Link from "next/link"
import { useParams, useRouter, useSearchParams } from "next/navigation"
import { API_URL, authHeader } from "@/lib/api"
import useFetch from "@/hooks/useFetch"
import useSend from "@/hooks/useSend"
import { RefundForm, refundRules } from "@/lib/formRules"
import { Order, Payment, PickupInfo, Refund } from "@/lib/types"
import StatusBadge from "@/components/StatusBadge"
import OrderSteps from "@/components/OrderSteps"
import CheckoutSteps from "@/components/CheckoutSteps"
import Message from "@/components/Message"
import ListState from "@/components/ListState"
import { useToast } from "@/components/Toast"
import SuccessModal from "@/components/SuccessModal"
import Icon from "@/components/Icon"


export default function OrderDetails() {

    const router = useRouter()
    const params = useParams<{ id: string }>()

    // only a number goes to the backend: "/orders/my" is another route
    const orderId = (/^\d+$/.test(params.id)) ? params.id : "0"

    // the payment page sends the customer here with ?paid=1.
    // Closing the pop-up makes it ?paid=seen: the thank-you text stays, the pop-up does not come back
    const paid = useSearchParams().get("paid")
    const justPaid = (paid == "1" || paid == "seen")

    const showToast = useToast()
    const { sending, error: sendError, send } = useSend()

    const main = useFetch<Order>("/orders/" + orderId)
    const pickupInfo = useFetch<PickupInfo>("/orders/" + orderId + "/pickup-info")
    const paymentList = useFetch<{ payments: Payment[] }>("/payments/orders/" + orderId)

    const order = main.data
    const pickup = pickupInfo.data
    const payments = paymentList.data?.payments ?? []

    // all refunds of this customer, then only the ones of this order
    const refundList = useFetch<Refund[]>((order) ? "/refunds/user/" + order.user_id : null)
    const refunds = (refundList.data ?? []).filter((r) => r.order_id == order?.order_id)

    let [refundForm, setRefundForm] = useState<RefundForm>({ reason: "" })
    let [refundError, setRefundError] = useState<string>("")

    // when the server was away, all parts of the page failed together
    function reloadAll() {
        main.reload()
        pickupInfo.reload()
        paymentList.reload()
        refundList.reload()
    }

    function closePopup() {
        window.history.replaceState(null, "", "/customer/orders/" + orderId + "?paid=seen")
    }

    function Validate(): boolean {
        const result = refundRules.safeParse(refundForm)

        setRefundError(result.error?.issues[0].message ?? "")
        return result.success
    }

    async function requestRefund() {
        if (!Validate()) {
            return
        }

        const ok = await send(() => axios.post(API_URL + "/refunds/request-refund", { order_id: Number(orderId), reason: refundForm.reason.trim() }, authHeader()))

        if (ok) {
            showToast("Refund requested. You can follow it on the Refunds page.")
            setRefundForm({ reason: "" })
            refundList.reload()
        }
    }

    const canPay = (order != undefined && order.order_status == "Pending Payment")

    // the same rules as the backend: paid, finished, and no other refund open or done
    const isFinished = (order != undefined && (order.order_status == "Picked Up" || order.order_status == "Cancelled"))
    const isPaid = payments.some((p) => p.payment_status == "Success")
    const canRefund = (isFinished && isPaid && refundList.data != undefined && refunds.every((r) => r.refund_status == "Rejected"))


    return (
        <div>
            {
                (paid == "1" && order?.order_status == "Confirmed") ? (
                    <SuccessModal title="Payment successful!" text="Your order is confirmed. Show the pickup code at the store." onClose={closePopup}
                        rows={[
                            { label: "Order number", value: "#" + order.order_id },
                            { label: "Amount paid", value: "৳" + order.total_amount },
                            ...((pickup?.pickup_code) ? [{ label: "Pickup code", value: pickup.pickup_code }] : []),
                        ]}>
                        <button className="btn btn-primary w-full" onClick={closePopup}>View order</button>
                        <button className="btn btn-outline w-full" onClick={() => { closePopup(); router.push("/customer/products") }}>Continue shopping</button>
                    </SuccessModal>
                ) : (<></>)
            }

            {
                (justPaid && order?.order_status == "Confirmed") ? (
                    <>
                        <CheckoutSteps current={3} />
                        <div role="status" className="text-center mb-6">
                            <span className="size-16 rounded-full bg-primary text-white inline-flex items-center justify-center mb-3"><Icon name="check" size={32} /></span>
                            <h1 className="text-[28px] font-bold leading-tight">Thank you! Your order is confirmed</h1>
                            <p className="text-muted">Payment successful. Show the pickup code to the store when you collect your order.</p>
                        </div>
                    </>
                ) : (<Link href="/customer/orders" className="link">← Back to my orders</Link>)
            }

            {
                (order == undefined) ? (<ListState loading={main.loading} error={main.error} count={0} emptyText="This order was not found." onRetry={reloadAll} />) : (
                    <div className="grid grid-cols-1 xl:grid-cols-[1fr_440px] gap-5 mt-4 items-start">

                        <div className="card">
                            <div className="card-band">
                                Order #{order.order_id}
                                <StatusBadge status={order.order_status} />
                            </div>

                            <div className="p-5">
                                {
                                    (order.order_status == "Cancelled" || order.order_status == "No Show") ? (<></>) : (
                                        <>
                                            <h2 className="text-base font-bold mb-3">Order progress</h2>
                                            <OrderSteps status={order.order_status} />
                                        </>
                                    )
                                }

                                <h2 className="text-base font-bold mt-5 mb-1">Items ordered</h2>
                                {
                                    order.items.map((item) => (
                                        <div key={item.item_id} className="flex justify-between border-b border-line py-3">
                                            <span>{item.item_name} <span className="text-muted">× {item.quantity} (৳{item.unit_price} each)</span></span>
                                            <span className="font-semibold">৳{(item.quantity * Number(item.unit_price)).toFixed(2)}</span>
                                        </div>
                                    ))
                                }

                                <div className="flex justify-between items-center rounded-[10px] bg-mint text-primary p-4 mt-4">
                                    <span className="font-semibold">Total</span>
                                    <span className="text-[22px] font-bold">৳{order.total_amount}</span>
                                </div>
                                <p className="text-sm text-muted mt-2">Placed {new Date(order.order_created_at).toLocaleString()} · Pickup</p>

                                {
                                    (canPay) ? (
                                        <div className="mt-5 border-t border-line pt-5">
                                            <p className="rounded-xl bg-gold-tint border border-gold-line text-gold-text font-medium p-3.5 mb-4">
                                                This order is waiting for payment.
                                                {(order.reservation_expires_at) ? " Your items are held until " + new Date(order.reservation_expires_at).toLocaleString() + "." : ""}
                                            </p>
                                            <Link href={"/customer/orders/" + order.order_id + "/pay"} className="btn btn-primary w-full">Pay ৳{order.total_amount} now →</Link>
                                        </div>
                                    ) : (<></>)
                                }

                                {(refundList.error) ? (<ListState loading={false} error={refundList.error} count={0} emptyText="" onRetry={reloadAll} />) : (<></>)}
                                {
                                    refunds.map((r) => (
                                        <div key={r.refund_id} className="mt-5 border-t border-line pt-5">
                                            <div className="flex justify-between items-center">
                                                <h2 className="text-base font-bold"><Link href={"/customer/refunds/" + r.refund_id} className="link">Refund #{r.refund_id}</Link> · ৳{r.refund_amount}</h2>
                                                <StatusBadge status={r.refund_status} />
                                            </div>
                                            <p className="text-muted mt-1 break-words">Reason: {r.reason}</p>
                                            {(r.admin_note) ? (<p className="text-muted break-words">Admin note: {r.admin_note}</p>) : (<></>)}
                                        </div>
                                    ))
                                }

                                {
                                    (canRefund) ? (
                                        <div className="mt-5 border-t border-line pt-5">
                                            <h2 className="text-base font-bold mb-2">Request a refund</h2>
                                            <textarea className="input w-full" rows={3} maxLength={500} aria-label="Reason for the refund" placeholder="Why do you need a refund?" value={refundForm.reason} onChange={(e) => {
                                                setRefundForm({ reason: e.target.value })
                                            }}></textarea>
                                            <span className="error-text" role="alert">{refundError}</span>
                                            <Message error={sendError} />
                                            <button className="btn btn-gold mt-2" disabled={sending} onClick={requestRefund}>{(sending) ? "Sending..." : "Request refund"}</button>
                                        </div>
                                    ) : (<></>)
                                }
                            </div>
                        </div>

                        <div className="flex flex-col gap-5">
                            {
                                (pickup) ? (
                                    <div className="rounded-2xl bg-mint-soft border border-mint-line p-5">
                                        <p className="flex items-center gap-2 font-bold text-primary mb-2"><Icon name="pin" size={18} /> Pickup details</p>
                                        <p className="font-semibold">{pickup.merchant.businessName}</p>
                                        <p>{pickup.merchant.pickupAddress ?? "Address not provided yet: call the store."}</p>
                                        <p className="text-muted">{pickup.merchant.pickupInstructions}</p>
                                        <p className="text-muted">Store phone: {pickup.merchant.contactPhone} · Zone: {pickup.zone.zoneName}</p>

                                        {
                                            (pickup.pickup_code) ? (
                                                <div className="rounded-[10px] bg-surface border border-dashed border-primary p-4 my-3 text-center">
                                                    <p className="text-sm text-muted">Your pickup code</p>
                                                    <p className="text-4xl font-bold tracking-widest text-primary">{pickup.pickup_code}</p>
                                                    <p className="text-sm text-muted">Show this code to the merchant when you collect the order.</p>
                                                </div>
                                            ) : (pickup.order_status == "Pending Payment") ? (
                                                <p className="text-muted mt-2">Your pickup code appears here after payment.</p>
                                            ) : (
                                                <p className="text-muted mt-2">No pickup code to show: this order is {pickup.order_status}.</p>
                                            )
                                        }
                                        <p className="text-sm text-muted mt-2">{pickup.instructions}</p>
                                    </div>
                                ) : (
                                    <div className="card"><ListState loading={pickupInfo.loading} error={pickupInfo.error} count={0} emptyText="No pickup details." onRetry={reloadAll} /></div>
                                )
                            }

                            <div className="card p-5">
                                <h2 className="text-base font-bold mb-1">Payment attempts</h2>
                                <ListState loading={paymentList.loading} error={paymentList.error} count={payments.length} emptyText="No payments yet." onRetry={reloadAll} />
                                {
                                    payments.map((p) => (
                                        <div key={p.payment_id} className="flex justify-between items-center border-b border-line last:border-0 py-3">
                                            <span>{p.payment_method} · ৳{p.amount}</span>
                                            <StatusBadge status={p.payment_status} />
                                        </div>
                                    ))
                                }
                            </div>

                            <p className="text-sm text-muted">Need help with this order? <Link href="/complaints" className="link">Contact support</Link></p>
                        </div>
                    </div>
                )
            }
        </div>
    )
}
