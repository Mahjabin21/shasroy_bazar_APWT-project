"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { CartItem, getCart, hasWrongQuantity, saveCart } from "@/lib/cart"
import CheckoutSteps from "@/components/CheckoutSteps"
import ProductImage from "@/components/ProductImage"
import Icon from "@/components/Icon"
import Stepper from "@/components/Stepper"
import ListState from "@/components/ListState"
import { useToast } from "@/components/Toast"


// Step 1 of ordering: review the items
export default function CartPage() {

    const showToast = useToast()

    let [cart, setCart] = useState<CartItem[]>([])
    let [loaded, setLoaded] = useState<boolean>(false)

    useEffect(() => {
        function loadData() {
            // the cart lives in this browser
            setCart(getCart())
            setLoaded(true)
        }

        loadData()
    }, [])

    function changeQuantity(index: number, quantity: number) {
        let updated = cart.map((c, i) => (i == index) ? { ...c, quantity: quantity } : c)
        setCart(updated)
        saveCart(updated)
    }

    function removeItem(index: number) {
        let updated = cart.filter((c, i) => i != index)
        setCart(updated)
        saveCart(updated)
        showToast(cart[index].name + " removed from your cart.")
    }

    const total = cart.reduce((sum, c) => sum + c.price * c.quantity, 0)

    if (!loaded) {
        return (<ListState loading={true} count={0} emptyText="" />)
    }


    return (
        <div>
            {
                (cart.length == 0) ? (
                    <div className="card p-10 text-center">
                        <span className="size-16 rounded-full bg-mint text-primary inline-flex items-center justify-center mb-3"><Icon name="cart" size={28} /></span>
                        <p className="card-title mb-1">Your cart is empty</p>
                        <Link href="/customer/products" className="link">Browse products in your zone →</Link>
                    </div>
                ) : (
                    <>
                    <CheckoutSteps current={0} />

                    <div className="grid grid-cols-1 lg:grid-cols-[1fr_360px] gap-5 items-start">
                        <div className="card">
                            <h2 className="text-lg font-bold px-5 py-4 border-b border-line">Items ({cart.length})</h2>
                            {
                                cart.map((c, index) => (
                                    <div key={c.type + c.id} className="flex flex-wrap items-center gap-x-6 gap-y-3 mx-5 py-4 border-b border-line last:border-0">
                                        <ProductImage name={(c.type == "bundle") ? "" : c.name} sizes="80px" className="size-20 bg-cream" />
                                        <div className="flex-1 min-w-32">
                                            <p className="text-base font-semibold">{c.name}</p>
                                            <p className="text-xs text-muted">{(c.type == "bundle") ? "Bundle" : "Product"} · ৳{c.price.toFixed(2)} each</p>
                                        </div>
                                        <div>
                                            <p className="text-xs text-muted mb-1">Quantity</p>
                                            <Stepper value={c.quantity} label={"Quantity of " + c.name} onChange={(n) => changeQuantity(index, n)} />
                                        </div>
                                        <div className="w-24">
                                            <p className="text-xs text-muted mb-1">Subtotal</p>
                                            <p className="text-base font-bold">৳{(c.price * c.quantity).toFixed(2)}</p>
                                        </div>
                                        <button className="link-danger text-xs" onClick={() => removeItem(index)}>Remove</button>
                                    </div>
                                ))
                            }
                        </div>

                        <div className="card p-5">
                            <h2 className="text-lg font-bold mb-3">Summary</h2>
                            <div className="flex justify-between text-muted mb-2"><span>Subtotal</span><span>৳{total.toFixed(2)}</span></div>
                            <div className="flex justify-between text-muted pb-4 border-b border-line"><span>Pickup fee</span><span>Free</span></div>
                            <div className="flex justify-between text-lg font-bold py-4"><span>Total</span><span>৳{total.toFixed(2)}</span></div>

                            {
                                (hasWrongQuantity(cart)) ? (
                                    <p role="alert" className="error-text">Every quantity must be a whole number of at least 1.</p>
                                ) : (<Link href="/customer/checkout" className="btn btn-primary w-full">Proceed to checkout →</Link>)
                            }
                            <Link href="/customer/products" className="btn btn-white w-full mt-2">Continue shopping</Link>
                            <p className="text-xs text-muted mt-3">All items in one order must come from the same merchant.</p>
                        </div>
                    </div>
                    </>
                )
            }
        </div>
    )
}
