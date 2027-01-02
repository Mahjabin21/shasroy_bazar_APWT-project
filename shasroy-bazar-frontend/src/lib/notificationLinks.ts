import { AppNotification } from "./types"


// The number of the thing that a notification is about.
// Examples: "Refund #4 requested for order #9" gives 4, "... eKYC request (ID: 7)." gives 7
function numberIn(message: string): string {
    const ids = [...message.matchAll(/\(ID: (\d+)\)/g)]

    if (ids.length > 0) {
        // the last one, because a store name can hold the same words
        return ids[ids.length - 1][1]
    }

    return message.match(/#(\d+)/)?.[1] ?? ""
}


// The page that a notification opens. "?item=4" lets the page show number 4 at once (see ShowItem)
export function notificationLink(n: AppNotification, role: string): string {

    const id = numberIn(n.message)
    const item = (id) ? "?item=" + id : ""

    if (role == "admin") {
        if (n.type.includes("REFUND")) return "/admin/refunds" + item
        if (n.type.includes("DONATION")) return "/admin/donations" + item
        if (n.type.includes("COMPLAINT")) return "/admin/complaints" + item
        if (n.type.includes("EKYC")) return "/admin/ekyc" + item
        if (n.type.includes("MERCHANT")) return "/admin/merchants" + item
        return "/admin"
    }

    if (n.type.startsWith("COMPLAINT")) return "/complaints" + item

    if (role == "merchant") {
        if (n.type.startsWith("PRODUCT") || n.type.startsWith("LISTING")) return "/merchant/products" + ((n.listingId) ? "?item=" + n.listingId : "")
        if (n.type.startsWith("DONATION")) return "/merchant/donations" + item
        if (n.type.startsWith("MERCHANT")) return "/merchant/profile"
        if (n.relatedOrderId) return "/merchant/orders?item=" + n.relatedOrderId
        return "/merchant"
    }

    if (n.type.startsWith("REFUND")) return "/customer/refunds" + item
    if (n.type.startsWith("DONATION")) return "/customer/donations" + item
    if (n.type.startsWith("ADVERTISEMENT")) return "/customer/advertisements" + item
    if (n.type.startsWith("EKYC")) return "/customer/ekyc"
    if (n.type.startsWith("ORGANIZATION")) return "/customer/organization"
    if (n.relatedOrderId) return "/customer/orders/" + n.relatedOrderId
    return "/customer"
}
