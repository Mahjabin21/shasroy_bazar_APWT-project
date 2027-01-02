import { beforeEach, describe, expect, it, vi } from "vitest"
import { addToCart, clearCart, getCart, type CartItem } from "./cart"

const rice: CartItem = { type: "listing", id: 1, name: "Rice", price: 60, quantity: 1 }


// a small browser: the cart uses only localStorage and one event
describe("cart", () => {

    let events = 0

    beforeEach(() => {
        const saved = new Map<string, string>()
        events = 0

        vi.stubGlobal("window", { dispatchEvent: () => { events++ } })
        vi.stubGlobal("localStorage", {
            getItem: (key: string) => saved.get(key) ?? null,
            setItem: (key: string, value: string) => saved.set(key, value),
            removeItem: (key: string) => saved.delete(key),
        })
        return () => vi.unstubAllGlobals()
    })

    it("is empty at the start", () => {
        expect(getCart()).toEqual([])
    })

    it("adds the quantity when the same product is added again", () => {
        addToCart(rice)
        addToCart({ ...rice, quantity: 2 })
        expect(getCart()).toEqual([{ ...rice, quantity: 3 }])
    })

    it("keeps a product and a bundle with the same number apart", () => {
        addToCart(rice)
        addToCart({ ...rice, type: "bundle", name: "Rice pack" })
        expect(getCart()).toHaveLength(2)
    })

    it("tells the page about every change, so the number in the header is right", () => {
        addToCart(rice)
        clearCart()
        expect(getCart()).toEqual([])
        expect(events).toBe(2)
    })

    it("is empty on the server, where there is no browser", () => {
        vi.unstubAllGlobals()
        expect(getCart()).toEqual([])
    })
})
