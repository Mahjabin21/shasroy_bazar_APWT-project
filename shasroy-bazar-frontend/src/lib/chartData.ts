import { Order } from "./types"

export type ChartPoint = {
    label: string,
    value: number,
}

const paidStatuses = ["Confirmed", "Preparing", "Ready for Pickup", "Picked Up"]


export function isPaid(o: Order): boolean {
    return paidStatuses.includes(o.order_status)
}

// Number of orders, or the money from paid orders, for each of the last days
export function perDay(orders: Order[], days: number, what: "orders" | "sales"): ChartPoint[] {

    const points: ChartPoint[] = []

    for (let i = days - 1; i >= 0; i--) {
        const day = new Date()
        day.setDate(day.getDate() - i)

        const sameDay = orders.filter((o) => new Date(o.order_created_at).toDateString() == day.toDateString())

        points.push({
            label: day.toLocaleDateString("en-GB", { day: "numeric", month: "short" }),
            value: (what == "orders") ? sameDay.length : sameDay.filter(isPaid).reduce((sum, o) => sum + Number(o.total_amount), 0),
        })
    }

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
