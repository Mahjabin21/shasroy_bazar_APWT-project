
// today in Bangladesh, as 2026-12-30 (also right on a server in another country)
export function todayDate(): string {
    return new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Dhaka" })
}

// whole days from today until the expiry date
export function daysLeft(expiryDate: string): number {
    const ms = new Date(expiryDate.slice(0, 10)).getTime() - new Date(todayDate()).getTime()
    return Math.round(ms / (1000 * 60 * 60 * 24))
}
