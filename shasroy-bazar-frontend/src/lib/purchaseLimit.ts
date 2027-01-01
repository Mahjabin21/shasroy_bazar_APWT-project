
// Shape of a limit in GET /purchase-limits/listing/:listingId
export type PurchaseLimit = {
    purchase_limit_id: number,
    listing_id: number,
    max_quantity: number,
    period_type: string,
    created_at: string,
}

// daily -> "5 per day"
export const periodNames: Record<string, string> = { daily: "day", weekly: "week", monthly: "month" }
