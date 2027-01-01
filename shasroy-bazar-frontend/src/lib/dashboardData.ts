type Entry = { order_status: string, order_created_at: string, total_amount: string }
export type Bar = { label: string, value: number }

export function statusCounts(orders: Entry[]): Bar[] {
    const counts = new Map<string, number>()
    for (const order of orders) {
        const label = order.order_status
        counts.set(label, (counts.get(label) ?? 0) + 1)
    }
    return Array.from(counts, ([label, value]) => ({ label, value })).sort((a, b) => b.value - a.value)
}

// The order creation date determines its month. Add in paisa, round only once per order.
export function completedTotals(orders: Entry[], now: Date): Bar[] {
    const dhaka = new Intl.DateTimeFormat("en-US", { timeZone: "Asia/Dhaka", year: "numeric", month: "numeric" })
    function month(date: Date) {
        const parts = dhaka.formatToParts(date)
        return Number(parts.find(p => p.type === "year")?.value) * 12 + Number(parts.find(p => p.type === "month")?.value) - 1
    }
    const first = month(now) - 5
    const totals = Array<number>(6).fill(0)
    for (const order of orders) {
        if (order.order_status !== "Picked Up") continue
        const date = new Date(order.order_created_at)
        const amount = Number(order.total_amount)
        if (!Number.isFinite(date.getTime()) || !Number.isFinite(amount)) continue
        const index = month(date) - first
        if (index >= 0 && index < 6) totals[index] += Math.round(amount * 100)
    }
    return totals.map((value, i) => ({
        label: new Date(Date.UTC(Math.floor((first + i) / 12), (first + i) % 12, 1)).toLocaleDateString("en-GB", { timeZone: "UTC", month: "short", year: "2-digit" }),
        value: value / 100,
    }))
}

export function stockCounts(products: { quantityAvailable: string | number, listingStatus: string }[]): Bar[] {
    const rows = [{label: "Out of stock", value: 0}, {label: "Below 10, in stock", value: 0}, {label: "10 or more", value: 0}]
    for (const product of products) {
        if (product.listingStatus === "REMOVED") continue
        const n = Number(product.quantityAvailable)
        rows[n <= 0 ? 0 : n < 10 ? 1 : 2].value++
    }
    return rows
}
