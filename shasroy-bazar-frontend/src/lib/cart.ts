// The cart is kept in the browser (localStorage) until the order is placed.
// Every customer has their own cart, because people can share one browser.

import { getLoginId } from "./auth"

export type CartItem = {
    type: "listing" | "bundle",
    id: number,
    name: string,
    price: number,
    quantity: number,
}


function cartKey(): string {
    return "cart-" + getLoginId()
}


export function getCart(): CartItem[] {

    if (typeof window == "undefined") {
        return []
    }

    let saved = localStorage.getItem(cartKey())

    if (saved) {
        try {
            const cart = JSON.parse(saved)
            return (Array.isArray(cart)) ? cart as CartItem[] : []
        }
        catch {
            // a damaged cart must not break every page: start with an empty one
            return []
        }
    }

    return []
}

// The backend refuses 0, 1.5 and an empty quantity
export function hasWrongQuantity(cart: CartItem[]): boolean {
    return cart.some((c) => !Number.isInteger(c.quantity) || c.quantity < 1)
}

export function saveCart(cart: CartItem[]) {
    localStorage.setItem(cartKey(), JSON.stringify(cart))
    window.dispatchEvent(new Event("shop-updated"))
}

export function addToCart(item: CartItem) {

    let cart = getCart()
    let existing = cart.find((c) => c.type == item.type && c.id == item.id)

    if (existing) {
        existing.quantity = existing.quantity + item.quantity
    }
    else {
        cart.push(item)
    }

    saveCart(cart)
}

export function clearCart() {
    localStorage.removeItem(cartKey())
    window.dispatchEvent(new Event("shop-updated"))
}
