
// Shape of GET /administrator/reports/summary
export type Report = {
    generatedAt: string,
    users: { byAccountStatus: Record<string, number>, byEkycStatus: Record<string, number> },
    merchants: Record<string, number>,
    products: { byListingStatus: Record<string, number>, byModerationStatus: Record<string, number> },
    orders: Record<string, number>,
    sales: { grossSales: string, refunded: string, unitsCollected: number },
    payments: Record<string, number>,
    donations: { byStatus: Record<string, number>, unitsAllocatedOrHandedOver: string },
    expiryRemovals: number,
    complaints: Record<string, number>,
    advertisingRevenue: string,
}


export function total(counts: Record<string, number>): number {
    return Object.values(counts).reduce((sum, n) => sum + Number(n), 0)
}
