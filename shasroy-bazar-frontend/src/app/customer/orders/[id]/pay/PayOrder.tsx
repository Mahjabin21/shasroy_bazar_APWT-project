"use client"

import { useEffect, useState } from "react"
import axios from "axios"
import Link from "next/link"
import { useParams, useRouter, useSearchParams } from "next/navigation"
import { API_URL, authHeader, getErrorMessage } from "@/lib/api"
import { paymentMethods } from "@/lib/payment"
import { Order } from "@/lib/types"
import CheckoutSteps from "@/components/CheckoutSteps"
import Message from "@/components/Message"
import SuccessModal from "@/components/SuccessModal"

export type PayForm = {
    payment_method: string,
    simulation_result: string,
}


// what the customer reads after coming back from SSLCommerz: ?payment=failed
const returnMessages: Record<string, string> = {
    failed: "The payment failed. You can try again.",
    cancelled: "You cancelled the payment. You can try again.",
    unknown: "We could not confirm the payment with SSLCommerz. Check My payments before you pay again.",
    review: "Your payment is being checked by SSLCommerz, so the order is on hold. Please do not pay again.",
    refund: "Your payment arrived too late for this order. Please open a complaint to get a refund.",
}


// Step 3 of ordering. SSLCommerz runs in test mode and the demo payment is simulated, no real money moves.
export default function PayOrder() {

    const router = useRouter()
    const params = useParams<{ id: string }>()
    const orderId = params.id

    // the method chosen at checkout comes in the address: ?method=bKash
    const searchParams = useSearchParams()
    const method = paymentMethods.find((m) => m.value == searchParams.get("method"))?.value ?? "bKash"
    const returnMessage = returnMessages[searchParams.get("payment") ?? ""] ?? ""

    // the checkout page sends the customer here with ?placed=1
    const justPlaced = (searchParams.get("placed") == "1")

    let [order, setOrder] = useState<Order | null>(null)
    let [payForm, setPayForm] = useState<PayForm>({ payment_method: method, simulation_result: "success" })
    let [paying, setPaying] = useState<boolean>(false)
    let [error, setError] = useState<string>(returnMessage)

    useEffect(() => {
        async function loadData() {
            try {
                const res = await axios.get<Order>(API_URL + "/orders/" + orderId, authHeader())
                setOrder(res.data)
            }
            catch (err) {
                setError(getErrorMessage(err))
            }
        }

        loadData()
    }, [orderId])

    // take "placed" out of the address, so a refresh does not show the pop-up again
    function closePopup() {
        window.history.replaceState(null, "", "/customer/orders/" + orderId + "/pay?method=" + encodeURIComponent(method))
    }

    async function payOnline() {
        setError("")
        setPaying(true)

        try {
            const res = await axios.post<{ payment_url: string }>(API_URL + "/payments/orders/" + orderId + "/sslcommerz", {}, authHeader())
            // leave the shop and open the SSLCommerz page
            window.location.href = res.data.payment_url
        }
        catch (err) {
            setError(getErrorMessage(err))
            setPaying(false)
        }
    }

    async function pay() {
        setError("")
        setPaying(true)

        try {
            const res = await axios.post<{ message: string, order_status: string }>(API_URL + "/payments/orders/" + orderId + "/simulate", {
                payment_method: payForm.payment_method,
                simulation_result: payForm.simulation_result,
                // a new reference for every payment attempt
                idempotency_ref: crypto.randomUUID(),
            }, authHeader())

            if (res.data.order_status == "Confirmed") {
                // paid: show the confirmation page
                router.replace("/customer/orders/" + orderId + "?paid=1")
                return
            }

            setError(res.data.message)
        }
        catch (err) {
            setError(getErrorMessage(err))
        }

        setPaying(false)
    }

    if (order == null) {
        return (error) ? (<Message error={error} />) : (<p>Loading payment...</p>)
    }

    if (order.order_status != "Pending Payment") {
        return (
            <div className="card p-10 text-center">
                <p className="card-title mb-1">This order does not need a payment</p>
                <p className="text-muted mb-3">Its status is {order.order_status}.</p>
                <Message error={returnMessage} />
                <Link href={"/customer/orders/" + orderId} className="btn btn-primary">View order</Link>
            </div>
        )
    }


    return (
        <div>
            {
                (justPlaced) ? (
                    <SuccessModal title="Order placed!" text="Your items are reserved. Pay now to confirm the order." onClose={closePopup}
                        rows={[
                            { label: "Order number", value: "#" + order.order_id },
                            { label: "Total to pay", value: "৳" + order.total_amount },
                            ...((order.reservation_expires_at) ? [{ label: "Pay before", value: new Date(order.reservation_expires_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) }] : []),
                        ]}>
                        <button className="btn btn-primary w-full" onClick={closePopup}>Continue to payment</button>
                        <button className="btn btn-outline w-full" onClick={() => router.replace("/customer/orders/" + orderId)}>Pay later</button>
                    </SuccessModal>
                ) : (<></>)
            }

            <CheckoutSteps current={2} />

            <div className="card max-w-[520px] mx-auto p-6 sm:p-8">
                <p className="text-center text-muted">Order #{order.order_id}</p>
                <h1 className="text-center text-4xl font-bold text-primary mt-1 mb-5">৳{order.total_amount}</h1>

                {
                    (order.reservation_expires_at) ? (
                        <p className="rounded-xl bg-gold-tint border border-gold-line text-gold-text font-medium text-center p-3.5 mb-5">
                            Your items are held until {new Date(order.reservation_expires_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}. Pay before then.
                        </p>
                    ) : (<></>)
                }

                <button className="btn btn-primary w-full" disabled={paying} onClick={payOnline}>Pay online with SSLCommerz</button>
                <p className="text-center text-muted text-sm mt-2">Test mode: card, bKash or Nagad, no real money</p>

                <Message error={error} />

                <p className="text-center text-muted text-sm border-t border-line pt-4 mt-5 mb-3">Or use the demo payment</p>

                <label className="label" htmlFor="payment_method">Pay with</label>
                <select className="input w-full" id="payment_method" value={payForm.payment_method} onChange={(e) => setPayForm({ ...payForm, payment_method: e.target.value })}>
                    {paymentMethods.map((m) => (<option key={m.value}>{m.value}</option>))}
                </select>

                <label className="label mt-4" htmlFor="simulation_result">Test result (demo only, no real money moves)</label>
                <select className="input w-full" id="simulation_result" value={payForm.simulation_result} onChange={(e) => setPayForm({ ...payForm, simulation_result: e.target.value })}>
                    <option value="success">Payment succeeds</option>
                    <option value="failure">Payment fails</option>
                </select>

                <button className="btn btn-outline w-full mt-5" disabled={paying} onClick={pay}>
                    {(paying) ? "Processing..." : "Pay ৳" + order.total_amount}
                </button>
                <Link href={"/customer/orders/" + orderId} className="block text-center link text-sm mt-4">Pay later</Link>
            </div>
        </div>
    )
}
