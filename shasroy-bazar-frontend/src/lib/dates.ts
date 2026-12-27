
// whole days from today until the expiry date
export function daysLeft(expiryDate: string): number {
    const ms = new Date(expiryDate).getTime() - new Date().getTime()
    return Math.ceil(ms / (1000 * 60 * 60 * 24))
}
