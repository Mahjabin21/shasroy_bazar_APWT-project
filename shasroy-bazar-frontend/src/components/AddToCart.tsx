"use client"

import { useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { addToCart } from "@/lib/cart"
import Stepper from "./Stepper"


interface AddToCartProps {
    type: "listing" | "bundle",
    id: number,
    name: string,
    price: number,
    maxQuantity: number,
}


export default function AddToCart({ type, id, name, price, maxQuantity }: AddToCartProps) {

    const router = useRouter()

    let [quantity, setQuantity] = useState<number>(1)
    let [error, setError] = useState<string>("")
    let [added, setAdded] = useState<boolean>(false)

    const soldOut = maxQuantity < 1

    // returns true when the item is in the cart
    function add(): boolean {
        setAdded(false)

        if (!Number.isInteger(quantity) || quantity < 1) {
            setError("Quantity must be a whole number of at least 1")
            return false
        }

        if (quantity > maxQuantity) {
            setError("Only " + maxQuantity + " available")
            return false
        }

        setError("")
        addToCart({ type: type, id: id, name: name, price: price, quantity: quantity })
        setAdded(true)
        return true
    }

    return (
        <div className="mt-4">
            <div className="flex items-center justify-between mb-3">
                <Stepper value={quantity} label="Quantity" onChange={setQuantity} />
                <p className="text-lg font-bold">Total: ৳{(price * quantity).toFixed(2)}</p>
            </div>

            <div className="grid grid-cols-2 gap-3">
                <button className="btn btn-primary" disabled={soldOut} onClick={add}>{(soldOut) ? "Sold out" : "Add to cart +"}</button>
                <button className="btn btn-gold-solid" disabled={soldOut} onClick={() => {
                    if (add()) {
                        router.push("/customer/checkout")
                    }
                }}>Buy now →</button>
            </div>

            {(error) ? (<p className="error-text mt-2">{error}</p>) : (<></>)}

            {
                (added) ? (
                    <p className="text-primary font-medium mt-2">Added to cart. <Link href="/customer/cart" className="underline">Go to cart</Link></p>
                ) : (<></>)
            }
        </div>
    )

}
