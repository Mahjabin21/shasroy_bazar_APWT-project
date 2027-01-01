import { Product } from "./types"


// how much cheaper the sale price is than the merchant's own price, in percent (0 when it is not cheaper)
export function percentOff(p: Product): number {
    const own = Number(p.merchantOriginalPrice)

    if (!(own > 0)) {
        return 0
    }

    return Math.max(0, Math.round((1 - Number(p.systemPrice) / own) * 100))
}
