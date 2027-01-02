// Endpoints use the listing id, not the removal or bundle item id.
export const stockPath = (listing: number) => "/inventory/" + listing
export const removalPath = (listing: number) => "/expiry/removals/" + listing
export const itemPath = (bundle: number, listing: number) => "/bundles/" + bundle + "/items/" + listing

export function wholeQuantity(value: string) {
    const n = Number(value)
    return Number.isInteger(n) && n >= 1 && n <= 99999999 ? n : null
}
