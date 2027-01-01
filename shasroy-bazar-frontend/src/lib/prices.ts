import { Product } from "./types"


// how much cheaper the sale price is than the merchant's own price, in percent (0 when it is not cheaper or has no price yet)
export function percentOff(p: Product): number {
    const own = Number(p.merchantOriginalPrice)

    if (!(own > 0) || p.systemPrice == null) {
        return 0
    }

    return Math.max(0, Math.round((1 - Number(p.systemPrice) / own) * 100))
}


// the sale price as text, also for a listing that waits for a market price
export function salePrice(p: Product): string {
    return (p.systemPrice == null) ? "On hold" : "Tk " + p.systemPrice
}
