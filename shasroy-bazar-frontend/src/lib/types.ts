// Shapes of the data returned by the Shasroy Bazar backend.
// Decimal columns (prices, quantities) come back from PostgreSQL as strings, e.g. "25.00".


// ---------- zones
export type Zone = {
    zoneId: number,
    zoneName: string,
    boundaryDefinition: string,
    zoneStatus: string,
    createdAt: string,
}


// ---------- products
export type Product = {
    listingId: number,
    productName: string,
    category: string,
    description: string | null,
    quantityAvailable: string,
    unit: string,
    productPhotoUrl: string | null,
    expiryDate: string,
    expiryPhotoUrl: string,
    merchantOriginalPrice: string,
    mrp: string | null,               // price printed on the pack, only for packaged goods
    mrpPhotoUrl: string | null,
    systemPrice: string | null,       // null = on hold, no market price was found yet
    listingStatus: string,
    moderationStatus: string,
    reviewReason: string | null,
    reviewedAt: string | null,
    merchantId: number,
    createdAt: string,
    updatedAt: string,
}

export type ProductSearchResult = {
    items: Product[],
    pagination: {
        page: number,
        limit: number,
        total: number,
        totalPages: number,
    },
}


// ---------- bundles
export type BundleItem = {
    bundleId: number,
    listingId: number,
    product: Product,
    quantity: string,
}

export type Bundle = {
    bundleId: number,
    bundleName: string,
    bundlePrice: string,
    bundleStatus: string,
    merchantId: number,
    items?: BundleItem[],
    createdAt: string,
    updatedAt: string,
}


// ---------- orders and payments
export type OrderItem = {
    item_id: number,
    quantity: number,
    unit_price: string,
    order_id: number,
    listing_id: number | null,
    bundle_id: number | null,
    item_name?: string,
}

export type Order = {
    order_id: number,
    order_status: string,
    pickup_code: string | null,
    pickup_time: string | null,
    reservation_expires_at: string | null,
    fulfillment_type: string,
    merchant_handover_at: string | null,
    no_show_at: string | null,
    total_amount: string,
    order_created_at: string,
    user_id: number,
    zone_id: number,
    items: OrderItem[],
}

export type PickupInfo = {
    order_id: number,
    order_status: string,
    fulfillment_type: string,
    pickup_code: string | null,
    reservation_expires_at: string | null,
    zone: {
        zoneId: number,
        zoneName: string,
    },
    merchant: {
        merchantId: number,
        businessName: string,
        contactPhone: string,
        pickupAddress: string | null,
        pickupInstructions: string | null,
    },
    instructions: string,
}

export type Payment = {
    payment_id: number,
    order_id: number,
    amount: string,
    payment_method: string,
    payment_status: string,
    provider_txn_id: string,
    initiated_at: string,
    confirmed_at: string | null,
}

export type Refund = {
    refund_id: number,
    order_id: number,
    user_id: number,
    reason: string,
    refund_amount: string,
    refund_status: string,
    admin_note: string | null,
    requested_at: string,
    processed_at: string | null,
}


// ---------- merchants
export type Merchant = {
    merchantId: number,
    businessName: string,
    businessCategory: string,
    contactPerson: string,
    contactPhone: string,
    tradeLicenseRef?: string | null,
    status: string,
    reviewReason?: string | null,
    reviewedAt?: string | null,
    reviewedBy?: string | null,
    pickupAddress?: string | null,
    pickupInstructions?: string | null,
    userId?: number,
}

// what a customer sees about their own application
export type MerchantApplication = {
    businessName: string,
    businessCategory: string,
    contactPerson: string,
    contactPhone: string,
    tradeLicenseRef: string | null,
    pickupAddress: string | null,
    pickupInstructions: string | null,
    status: string,
    reviewReason: string | null,
    hasStoreLogin: boolean,
}

export type MerchantDocument = {
    documentId: number,
    merchantId: number,
    documentType: string,
    documentUrl: string,
    submittedAt: string,
}


// ---------- donations and organizations
export type Organization = {
    org_id: number,
    org_name: string,
    contact_person: string,
    contact_phone: string,
    organization_status: string,
    verified_at: string | null,
    rejection_reason?: string | null,
    user?: {
        userId: number,
        fullName: string,
        mobileNumber: string,
    },
}

export type Donation = {
    donation_id: number,
    quantity: string,
    donation_status: string,
    rejection_reason: string | null,
    allocated_at: string | null,
    listing: Product,
    zone?: Zone,
    user?: {
        userId: number,
        fullName: string,
    } | null,
    merchant?: {
        merchantId: number,
        businessName: string,
    } | null,
    allocatedOrg: Organization | null,
}


// ---------- advertisements
export type Advertisement = {
    ad_id: number,
    campaign_name: string,
    content_url: string,
    start_date: string,
    end_date: string,
    budget: string,
    ad_status: string,
    review_reason: string | null,
    reviewed_at: string | null,
    organization?: Organization,
}


// ---------- complaints
export type Complaint = {
    complaintId: number,
    category: string,
    subject: string,
    description: string,
    evidenceUrl?: string | null,
    status: string,
    resolutionNotes?: string | null,
    relatedEntityType: string | null,
    relatedEntityId: number | null,
    submittedByUserId?: number | null,
    submittedByMerchantId?: number | null,
    assignedAdminId?: number | null,
    createdAt: string,
    updatedAt: string,
}


// ---------- notifications
export type AppNotification = {
    notificationId: number,
    type: string,
    title: string | null,
    message: string,
    isRead: boolean,
    createdAt: string,
    relatedOrderId: number | null,
    // the product of a product notification; empty for older ones
    listingId: number | null,
}
