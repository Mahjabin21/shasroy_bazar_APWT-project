"use client"

import { useEffect, useState } from "react"
import axios from "axios"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { API_URL, authHeader, getErrorMessage, isNotFound } from "@/lib/api"
import { CartItem, getCart, clearCart, hasWrongQuantity } from "@/lib/cart"
import { paymentMethods } from "@/lib/payment"
import { Order } from "@/lib/types"
import CheckoutSteps from "@/components/CheckoutSteps"
import Message from "@/components/Message"
import Icon from "@/components/Icon"


// Step 2 of ordering: check the pickup zone, choose how to pay, place the order
export default function CheckoutPage() {

    const router = useRouter()

    let [cart, setCart] = useState<CartItem[]>([])
    let [loaded, setLoaded] = useState<boolean>(false)
    let [zoneId, setZoneId] = useState<number>(0)
    let [zoneName, setZoneName] = useState<string>("")
    let [ekycStatus, setEkycStatus] = useState<string>("")
    let [method, setMethod] = useState<string>("bKash")
    let [placing, setPlacing] = useState<boolean>(false)
    let [error, setError] = useState<string>("")

    useEffect(() => {
        async function loadData() {
            // the cart lives in this browser; the zone comes from the backend
            setCart(getCart())

            try {
                const res = await axios.get<{ selectedZone: { zoneId: number, zoneName: string } | null }>(API_URL + "/users/selected-zone", authHeader())

                if (res.data.selectedZone) {
                    setZoneId(res.data.selectedZone.zoneId)
                    setZoneName(res.data.selectedZone.zoneName)
                }
            }
            catch (err) {
                setError(getErrorMessage(err))
            }

            // only customers with a verified eKYC can order
            try {
                const res = await axios.get<{ verificationStatus: string }>(API_URL + "/ekyc/status", authHeader())
                setEkycStatus(res.data.verificationStatus)
            }
            catch (err) {
                setEkycStatus((isNotFound(err)) ? "not submitted" : "unknown")
            }

            setLoaded(true)
        }

        loadData()
    }, [])

    async function placeOrder() {
        setError("")

        if (hasWrongQuantity(cart)) {
            setError("Every quantity must be a whole number of at least 1. Go back to the cart to change it.")
            return
        }

        setPlacing(true)

        try {
            const res = await axios.post<Order>(API_URL + "/orders/place-order", {
                zone_id: zoneId,
                fulfillment_type: "pickup",
                items: cart.map((c) => (c.type == "listing")
                    ? { listing_id: c.id, quantity: c.quantity }
                    : { bundle_id: c.id, quantity: c.quantity }),
            }, authHeader())

            // replace: the browser's back button must not return to a finished checkout
            router.replace("/customer/orders/" + res.data.order_id + "/pay?placed=1&method=" + encodeURIComponent(method))
            clearCart()
        }
        catch (err) {
            setError(getErrorMessage(err))
            setPlacing(false)
        }
    }

    const needsEkyc = ["not submitted", "pending", "rejected"].includes(ekycStatus)
    const total = cart.reduce((sum, c) => sum + c.price * c.quantity, 0)

    if (!loaded) {
        return (<p>Loading checkout...</p>)
    }

    if (cart.length == 0) {
        return (
            <div className="card p-10 text-center">
                <p className="card-title mb-1">Your cart is empty</p>
                <Link href="/customer/products" className="link">Browse products in your zone →</Link>
            </div>
        )
    }


    return (
        <div>
            <CheckoutSteps current={1} />
            <h1 className="text-[28px] font-bold leading-tight mb-5">Checkout</h1>

            <div className="grid grid-cols-1 lg:grid-cols-[1fr_400px] gap-5 items-start">
                <div className="flex flex-col gap-5">
                    <div className="card p-5">
                        <h2 className="text-lg font-bold mb-3">1. Pickup</h2>
                        <div className="flex items-center gap-4 rounded-[10px] bg-mint p-4">
                            <span className="text-primary"><Icon name="pin" size={24} /></span>
                            <div>
                                <p className="font-semibold">{(zoneName) ? "Pick up in " + zoneName : "No zone selected"}</p>
                                <p className="text-sm text-muted">The store address and your 6-digit pickup code appear after payment.</p>
                            </div>
                            <Link href="/customer/zone" className="link ml-auto">Change</Link>
                        </div>
                    </div>

                    <div className="card p-5">
                        <h2 className="text-lg font-bold mb-3">2. Payment method</h2>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            {
                                paymentMethods.map((m) => (
                                    <label key={m.value} className={(m.value == method)
                                        ? "flex items-center gap-3 rounded-[10px] border-2 border-primary bg-mint-soft p-4 cursor-pointer"
                                        : "flex items-center gap-3 rounded-[10px] border-2 border-line p-4 hover:border-primary cursor-pointer"}>
                                        <input type="radio" name="method" className="size-4 accent-primary" checked={m.value == method} onChange={() => setMethod(m.value)}></input>
                                        <span>
                                            <span className="block font-semibold">{m.value}</span>
                                            <span className="block text-xs text-muted">{m.hint}</span>
                                        </span>
                                    </label>
                                ))
                            }
                        </div>
                    </div>
                </div>

                <div className="card p-5">
                    <div className="flex justify-between mb-2">
                        <h2 className="text-lg font-bold">Order summary</h2>
                        <Link href="/customer/cart" className="link text-sm">Edit cart</Link>
                    </div>
                    {
                        cart.map((c) => (
                            <div key={c.type + c.id} className="flex justify-between border-b border-line py-3">
                                <span>{c.name} <span className="text-muted">× {c.quantity}</span></span>
                                <span className="font-semibold">৳{(c.price * c.quantity).toFixed(2)}</span>
                            </div>
                        ))
                    }
                    <div className="flex justify-between text-muted pt-3"><span>Pickup fee</span><span>Free</span></div>
                    <div className="flex justify-between text-lg font-bold py-4"><span>Total</span><span>৳{total.toFixed(2)}</span></div>

                    {
                        (zoneId == 0) ? (
                            <p className="rounded-xl bg-gold-tint border border-gold-line text-gold-text font-medium p-3.5 mb-3">Choose a pickup zone first. <Link href="/customer/zone" className="font-bold underline">Choose zone →</Link></p>
                        ) : (ekycStatus == "pending") ? (
                            <p className="rounded-xl bg-gold-tint border border-gold-line text-gold-text font-medium p-3.5 mb-3">Your eKYC is being reviewed. You can place the order after an administrator verifies it. Your cart is saved.</p>
                        ) : (needsEkyc) ? (
                            <p className="rounded-xl bg-gold-tint border border-gold-line text-gold-text font-medium p-3.5 mb-3">Ordering needs a verified identity. <Link href="/customer/ekyc" className="font-bold underline">Complete eKYC →</Link></p>
                        ) : (<></>)
                    }

                    {/* next to the button, so it is also seen on a phone */}
                    <Message error={error} />

                    <button className="btn btn-primary w-full" disabled={placing || needsEkyc || zoneId == 0} onClick={placeOrder}>
                        {(placing) ? "Placing order..." : "Place order →"}
                    </button>
                    <p className="text-xs text-muted text-center mt-3">You pay on the next step.</p>
                </div>
            </div>
        </div>
    )
}
