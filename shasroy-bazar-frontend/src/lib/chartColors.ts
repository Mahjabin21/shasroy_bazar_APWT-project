
// Chart colours. They were checked so that colour-blind people can tell them apart.
// The values live in globals.css, with lighter ones for the dark theme
const green = "var(--color-chart-green)"
const yellow = "var(--color-chart-yellow)"
const blue = "var(--color-chart-blue)"
const red = "var(--color-chart-red)"
const purple = "var(--color-chart-purple)"
const gray = "var(--color-chart-gray)"

// The same status has the same colour in every chart
const colors: Record<string, string> = {
    // good
    "approved": green, "verified": green, "active": green, "success": green, "delivered": green, "resolved": green, "completed": green,
    // waiting
    "pending": yellow, "submitted": yellow, "initiated": yellow, "under review": yellow,
    // on the way
    "assigned": blue, "pending payment": blue, "allocated": blue, "refunded": blue,
    // bad
    "rejected": red, "failed": red, "removed": red,
    // stopped for now, or being worked on
    "suspended": purple, "in progress": purple, "needs refund": purple,
    // finished or nothing yet
    "closed": gray, "cancelled": gray, "expired": gray, "deactivated": gray, "not submitted": gray,
}


// "IN_PROGRESS" -> "In progress"
export function statusLabel(status: string): string {
    const text = status.replaceAll("_", " ").toLowerCase()
    return text.charAt(0).toUpperCase() + text.slice(1)
}

export function statusColor(status: string): string {
    return colors[status.replaceAll("_", " ").toLowerCase()] ?? gray
}
