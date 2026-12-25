// The cart is kept in the browser (localStorage) until the order is placed.

export type CartItem = {
    type: "listing" | "bundle",
    id: number,
    name: string,
    price: number,
    quantity: number,
}


export function getCart(): CartItem[] {

    if (typeof window == "undefined") {
        return []
    }

    let saved = localStorage.getItem("cart")

    if (saved) {
        return JSON.parse(saved) as CartItem[]
    }

    return []
}

export function saveCart(cart: CartItem[]) {
    localStorage.setItem("cart", JSON.stringify(cart))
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
    localStorage.removeItem("cart")
    window.dispatchEvent(new Event("shop-updated"))
}
