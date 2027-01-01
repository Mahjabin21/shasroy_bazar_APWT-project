import { Order, Payment } from "./types"

export type ChartPoint = {
    label: string,
    value: number,
}


// Orders with a payment that was not refunded: the same rule as "sales" in the backend report,
// so a chart and the sales card always show the same money
export function paidOrders(orders: Order[], payments: Payment[]): Order[] {
    const paidIds = new Set(payments.filter((p) => p.payment_status == "Success").map((p) => p.order_id))
    return orders.filter((o) => paidIds.has(o.order_id))
}

// The day in Bangladesh, as "31 Dec" (also right on a server in another country)
function dayLabel(date: Date): string {
    return date.toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "Asia/Dhaka" })
}

// Number of orders, or their money, for each of the last days
export function perDay(orders: Order[], days: number, what: "orders" | "sales"): ChartPoint[] {

    const now = Date.now()
    const oneDay = 1000 * 60 * 60 * 24
    const points: ChartPoint[] = []

    for (let i = days - 1; i >= 0; i--) {
        points.push({ label: dayLabel(new Date(now - i * oneDay)), value: 0 })
    }

    // an older order cannot be in the chart, and "31 Dec" of last year is not today
    orders.filter((o) => now - new Date(o.order_created_at).getTime() < days * oneDay).forEach((o) => {
        const point = points.find((p) => p.label == dayLabel(new Date(o.order_created_at)))

        if (point) {
            point.value += (what == "orders") ? 1 : Number(o.total_amount)
        }
    })

    return points
}

// Adds up a value for each name, biggest first
export function sumBy(rows: ChartPoint[]): ChartPoint[] {

    const sums: Record<string, number> = {}
    rows.forEach((r) => { sums[r.label] = (sums[r.label] ?? 0) + r.value })

    return Object.entries(sums).map(([label, value]) => ({ label: label, value: value })).sort((a, b) => b.value - a.value)
}

// How many rows have each status
export function countBy(values: string[]): Record<string, number> {
    const counts: Record<string, number> = {}
    values.forEach((v) => { counts[v] = (counts[v] ?? 0) + 1 })
    return counts
}

// A round number for the top of a chart: 37 -> 40, 1280 -> 2000
export function niceMax(max: number): number {

    if (max <= 4) {
        return 4
    }

    const size = Math.pow(10, Math.floor(Math.log10(max)))
    const step = [1, 2, 4, 5, 6, 8, 10].find((s) => s * size >= max) ?? 10

    return step * size
}
