// Every action of an administrator that changes something (NFR-13).
// A new admin route needs a line here: test/action-log.e2e-spec.ts fails when one is missing.

type Body = Record<string, any>;

export type LoggedAction = {
  action: string;
  type: string;
  // where the number of the target is. Without it: the :id in the address
  param?: string;
  body?: string;
  // what was set, for actions without a reason
  details?: (body: Body, params: Record<string, string>) => string;
};

// How to find the name and the status of a target. Always one number as $1, never text from a request
export const targets: Record<string, string> = {
  user: 'SELECT full_name AS name, account_status AS status FROM users WHERE user_id = $1',
  merchant: 'SELECT business_name AS name, status FROM merchants WHERE merchant_id = $1',
  ekyc: 'SELECT u.full_name AS name, e.verification_status AS status FROM "EKYC_Verification" e JOIN users u ON u.user_id = e.user_id WHERE e.ekyc_id = $1',
  product: `SELECT product_name AS name,
    CASE WHEN listing_status::text = 'ACTIVE' THEN moderation_status::text ELSE listing_status::text END AS status
    FROM product_listing WHERE listing_id = $1`,
  organization: 'SELECT org_name AS name, organization_status AS status FROM organization WHERE org_id = $1',
  advertisement: 'SELECT campaign_name AS name, ad_status::text AS status FROM advertisement WHERE ad_id = $1',
  complaint: 'SELECT subject AS name, status::text AS status FROM complaints WHERE complaint_id = $1',
  donation: 'SELECT p.product_name AS name, d.donation_status AS status FROM donation d JOIN product_listing p ON p.listing_id = d.listing_id WHERE d.donation_id = $1',
  refund: `SELECT 'Order #' || order_id AS name, refund_status AS status FROM "Refund" WHERE refund_id = $1`,
  zone: 'SELECT zone_name AS name, zone_status AS status FROM service_zone WHERE zone_id = $1',
  limit: 'SELECT p.product_name AS name, NULL AS status FROM "Purchase_Limit" l JOIN product_listing p ON p.listing_id = l.listing_id WHERE l.purchase_limit_id = $1',
  setting: '',
};

// only the names of the fields, because a contact phone is personal
const changedFields = (b: Body) => `Changed: ${Object.keys(b).join(', ')}`;
const limitText = (b: Body) => `${b.max_quantity} for one customer, ${b.period_type ?? 'daily'}`;

export const loggedActions: Record<string, LoggedAction> = {
  // verification
  'PATCH /administrator/merchants/:id/approve': { action: 'MERCHANT_APPROVED', type: 'merchant' },
  'PATCH /administrator/merchants/:id/reject': { action: 'MERCHANT_REJECTED', type: 'merchant' },
  'PATCH /administrator/ekyc/:id/status': { action: 'EKYC_DECIDED', type: 'ekyc' },
  'PATCH /administrator/products/:id/approve': { action: 'PRODUCT_APPROVED', type: 'product' },
  'PATCH /administrator/products/:id/reject': { action: 'PRODUCT_REJECTED', type: 'product' },
  'PATCH /organizations/verify-organization/:id': { action: 'ORGANISATION_VERIFIED', type: 'organization' },
  'PATCH /organizations/reject-organization/:id': { action: 'ORGANISATION_REJECTED', type: 'organization' },
  'PATCH /advertisements/approve-advertisement/:id': { action: 'ADVERTISEMENT_APPROVED', type: 'advertisement' },
  'PATCH /advertisements/reject-advertisement/:id': { action: 'ADVERTISEMENT_REJECTED', type: 'advertisement' },

  // accounts, stores, listings and organisations
  'PATCH /administrator/users/:id/suspend': { action: 'USER_BLOCKED', type: 'user' },
  'PATCH /administrator/users/:id/reactivate': { action: 'USER_UNBLOCKED', type: 'user' },
  'PATCH /administrator/merchants/:id/suspend': { action: 'MERCHANT_SUSPENDED', type: 'merchant' },
  'PATCH /administrator/merchants/:id/deactivate': { action: 'MERCHANT_DEACTIVATED', type: 'merchant' },
  'PATCH /administrator/merchants/:id/reactivate': { action: 'MERCHANT_REACTIVATED', type: 'merchant' },
  'PATCH /administrator/products/:id/suspend': { action: 'PRODUCT_SUSPENDED', type: 'product' },
  'PATCH /administrator/products/:id/restore': { action: 'PRODUCT_RESTORED', type: 'product' },
  'PATCH /administrator/products/:id/remove': { action: 'PRODUCT_REMOVED', type: 'product' },
  'PATCH /organizations/update-organization/:id': { action: 'ORGANISATION_CHANGED', type: 'organization', details: changedFields },
  'DELETE /organizations/:id': { action: 'ORGANISATION_DELETED', type: 'organization' },
  'PATCH /advertisements/update-advertisement/:id': { action: 'ADVERTISEMENT_CHANGED', type: 'advertisement', details: changedFields },
  'PATCH /advertisements/suspend-advertisement/:id': { action: 'ADVERTISEMENT_SUSPENDED', type: 'advertisement' },
  'PATCH /advertisements/remove-advertisement/:id': { action: 'ADVERTISEMENT_REMOVED', type: 'advertisement' },

  // complaints, donations and refunds
  'PATCH /complaints/admin/:id/assign': { action: 'COMPLAINT_TAKEN', type: 'complaint' },
  'PATCH /complaints/admin/:id/status': { action: 'COMPLAINT_ANSWERED', type: 'complaint' },
  'PATCH /donations/allocate/:id': { action: 'DONATION_ALLOCATED', type: 'donation', details: (b) => `Organisation #${b.org_id}` },
  'PATCH /donations/reject/:id': { action: 'DONATION_REJECTED', type: 'donation' },
  'PATCH /donations/deliver/:id': { action: 'DONATION_DELIVERED', type: 'donation' },
  'PATCH /refunds/approve/:id': { action: 'REFUND_APPROVED', type: 'refund' },
  'PATCH /refunds/reject/:id': { action: 'REFUND_REJECTED', type: 'refund' },
  'PATCH /refunds/complete/:id': { action: 'REFUND_COMPLETED', type: 'refund' },

  // zones and rules
  'POST /service-zones/create-service-zone': { action: 'ZONE_CREATED', type: 'zone', details: (b) => b.zoneName },
  'PATCH /service-zones/:id': { action: 'ZONE_CHANGED', type: 'zone', details: changedFields },
  'PATCH /service-zones/:id/status': { action: 'ZONE_STATUS_CHANGED', type: 'zone' },
  'POST /merchant-zones/assign': { action: 'MERCHANT_ZONE_ADDED', type: 'merchant', body: 'merchantId', details: (b) => `Zone #${b.zoneId}` },
  'DELETE /merchant-zones/:merchantId/:zoneId': { action: 'MERCHANT_ZONE_REMOVED', type: 'merchant', param: 'merchantId', details: (_, p) => `Zone #${p.zoneId}` },
  'POST /purchase-limits/set-limit': { action: 'PURCHASE_LIMIT_SET', type: 'product', body: 'listing_id', details: limitText },
  'DELETE /purchase-limits/:id': { action: 'PURCHASE_LIMIT_REMOVED', type: 'limit' },
  'POST /pricing/market-prices': { action: 'MARKET_PRICE_ADDED', type: 'setting', details: (b) => `${b.productName ?? b.category}: Tk ${b.marketPrice} for 1 ${b.unit}` },
  'POST /pricing/market-prices/import': { action: 'PRICE_LIST_IMPORTED', type: 'setting', details: (b) => `${b.sourceName}, ${b.priceDate}` },
  'POST /pricing/discount-rules': { action: 'DISCOUNT_RULE_ADDED', type: 'setting', details: (b) => `${b.category ?? 'All categories'}: ${b.discountPercent}%` },
  'PATCH /expiry/settings': { action: 'EXPIRY_THRESHOLD_CHANGED', type: 'setting', details: (b) => `${b.thresholdDays} days` },
  'POST /expiry/check': { action: 'EXPIRY_CHECK_RUN', type: 'setting' },
  'POST /orders/release-expired-reservations': { action: 'UNPAID_ORDERS_RELEASED', type: 'setting' },
};
