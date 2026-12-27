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

export type PayForm = {
    payment_method: string,
    simulation_result: string,
}


// Step 3 of ordering. The backend simulates the payment, no real money moves.
export default function PayOrder() {

    const router = useRouter()
    const params = useParams<{ id: string }>()
    const orderId = params.id

    // the method chosen at checkout comes in the address: ?method=bKash
    const method = useSearchParams().get("method") ?? "bKash"

    let [order, setOrder] = useState<Order | null>(null)
    let [payForm, setPayForm] = useState<PayForm>({ payment_method: method, simulation_result: "success" })
    let [paying, setPaying] = useState<boolean>(false)
    let [error, setError] = useState<string>("")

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
                <Link href={"/customer/orders/" + orderId} className="btn btn-primary">View order</Link>
            </div>
        )
    }


    return (
        <div>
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

                <label className="label" htmlFor="payment_method">Pay with</label>
                <select className="input w-full" id="payment_method" value={payForm.payment_method} onChange={(e) => setPayForm({ ...payForm, payment_method: e.target.value })}>
                    {paymentMethods.map((m) => (<option key={m.value}>{m.value}</option>))}
                </select>

                <label className="label mt-4" htmlFor="simulation_result">Test result (demo only, no real money moves)</label>
                <select className="input w-full" id="simulation_result" value={payForm.simulation_result} onChange={(e) => setPayForm({ ...payForm, simulation_result: e.target.value })}>
                    <option value="success">Payment succeeds</option>
                    <option value="failure">Payment fails</option>
                </select>

                <Message error={error} />

                <button className="btn btn-primary w-full mt-5" disabled={paying} onClick={pay}>
                    {(paying) ? "Processing..." : "Pay ৳" + order.total_amount}
                </button>
                <Link href={"/customer/orders/" + orderId} className="block text-center link text-[13px] mt-4">Pay later</Link>
            </div>
        </div>
    )
}
