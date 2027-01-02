import type { IconName } from "@/components/Icon"


// Sidebar links for each role. title and subtitle are shown in the top bar.
export type MenuItem = {
    href: string,
    label: string,
    icon: IconName,
    title: string,
    subtitle: string,
}

// Customer sidebar: the Figma items first ...
export const userMenu: MenuItem[] = [
    { href: "/customer", label: "Home", icon: "home", title: "Good to see you!", subtitle: "Fresh deals from verified stores in your zone" },
    { href: "/customer/products", label: "Products", icon: "store", title: "Browse products", subtitle: "Discounted products available in your zone" },
    { href: "/customer/bundles", label: "Bundles", icon: "gift", title: "Food bundles", subtitle: "Ready-made packs from merchants in your zone, at one price" },
    { href: "/customer/orders", label: "My Orders", icon: "orders", title: "My Orders", subtitle: "View your purchases and pickup details." },
    { href: "/customer/donations", label: "Donations", icon: "heart", title: "Donations", subtitle: "Donate products from your zone. Verified organisations receive them." },
    { href: "/complaints", label: "Complaints", icon: "complaint", title: "Complaints", subtitle: "Get help with an order or product" },
    { href: "/notifications", label: "Notifications", icon: "bell", title: "Notifications", subtitle: "Order, payment and account alerts" },
]

// ... then the pages Figma groups under "My Profile"
export const accountMenu: MenuItem[] = [
    { href: "/customer/zone", label: "Service Zone", icon: "map", title: "Service Zone Selection", subtitle: "Choose your area to discover nearby products and merchants." },
    { href: "/customer/ekyc", label: "eKYC", icon: "shield", title: "eKYC Submission", subtitle: "Verify your identity to complete your customer account." },
    { href: "/customer/cart", label: "Cart", icon: "cart", title: "My Cart", subtitle: "Review your items, then go to checkout" },
    { href: "/customer/payments", label: "Payments", icon: "card", title: "Payments", subtitle: "Your payment history" },
    { href: "/customer/refunds", label: "Refunds", icon: "refund", title: "Refunds", subtitle: "Request a refund from the page of a picked-up or cancelled order" },
    { href: "/customer/organization", label: "Organisation", icon: "users", title: "Organisation", subtitle: "Organisations can receive donations and run campaigns after verification" },
    { href: "/customer/advertisements", label: "Advertisements", icon: "ads", title: "Advertisements", subtitle: "A campaign is reviewed after its budget is paid" },
    { href: "/customer/become-merchant", label: "Become a Merchant", icon: "building", title: "Become a Merchant", subtitle: "Apply to sell your surplus stock" },
]

export const merchantMenu: MenuItem[] = [
    { href: "/merchant", label: "Dashboard", icon: "dashboard", title: "Dashboard", subtitle: "Overview of your store" },
    { href: "/merchant/profile", label: "Business Profile", icon: "store", title: "Business Profile", subtitle: "Store information shown to customers" },
    { href: "/merchant/products", label: "Products", icon: "package", title: "Products", subtitle: "List and manage what you sell" },
    { href: "/merchant/inventory", label: "Inventory", icon: "warehouse", title: "Inventory", subtitle: "Track and update stock levels" },
    { href: "/merchant/expiry", label: "Expiry", icon: "clock", title: "Expiry Management", subtitle: "Catch near-expiry stock before it is wasted" },
    { href: "/merchant/pricing", label: "Pricing & Discounts", icon: "tag", title: "Pricing & Discounts", subtitle: "Prices and discounts set by the platform" },
    { href: "/merchant/bundles", label: "Bundles", icon: "gift", title: "Bundles", subtitle: "Group products into value packs" },
    { href: "/merchant/orders", label: "Orders", icon: "orders", title: "Orders & Fulfillment", subtitle: "Confirm, prepare and hand over pickup orders" },
    { href: "/merchant/donations", label: "Donations", icon: "heart", title: "Donation Management", subtitle: "Donate near-expiry food to verified organisations" },
    { href: "/complaints", label: "Complaints", icon: "complaint", title: "Complaints", subtitle: "Raise a complaint or contact support" },
    { href: "/notifications", label: "Notifications", icon: "bell", title: "Notifications", subtitle: "Order, stock and account alerts" },
]

export const adminMenu: MenuItem[] = [
    { href: "/admin", label: "Platform Overview", icon: "dashboard", title: "Platform Overview", subtitle: "Everything happening on Shasroy Bazar" },
    { href: "/admin/users", label: "Users", icon: "users", title: "User Management", subtitle: "Customer accounts and their orders" },
    { href: "/admin/merchants", label: "Merchants", icon: "store", title: "Merchant Verification", subtitle: "Review store registrations" },
    { href: "/admin/organizations", label: "Organisations", icon: "building", title: "Organisation Verification", subtitle: "Verify donation partners before they can collect food" },
    { href: "/admin/ekyc", label: "eKYC Review", icon: "shield", title: "eKYC Review", subtitle: "Check identity documents" },
    { href: "/admin/products", label: "Product Moderation", icon: "package", title: "Product Moderation", subtitle: "Review new and live listings" },
    { href: "/admin/zones", label: "Service Zones", icon: "map", title: "Service Zones", subtitle: "Where Shasroy Bazar operates" },
    { href: "/admin/pricing", label: "Pricing", icon: "tag", title: "Pricing", subtitle: "Market prices and discount rules" },
    { href: "/admin/purchase-limits", label: "Purchase Limits", icon: "limits", title: "Purchase Limits", subtitle: "Share stock fairly between customers" },
    { href: "/admin/expiry", label: "Expiry", icon: "clock", title: "Expiry Monitoring", subtitle: "Remove products that are close to expiry" },
    { href: "/admin/orders", label: "Orders", icon: "orders", title: "Orders", subtitle: "Every order on the platform" },
    { href: "/admin/payments", label: "Payments", icon: "card", title: "Payments", subtitle: "Payment records and channels" },
    { href: "/admin/refunds", label: "Refunds", icon: "refund", title: "Refunds", subtitle: "Review and complete refund requests" },
    { href: "/admin/donations", label: "Donations", icon: "heart", title: "Donations", subtitle: "Allocate donations to organisations" },
    { href: "/admin/advertisements", label: "Advertisements", icon: "ads", title: "Advertisement Approval", subtitle: "Review paid promotions before they go live" },
    { href: "/admin/complaints", label: "Complaints", icon: "complaint", title: "Complaints & Monitoring", subtitle: "Handle complaints from customers and merchants" },
    { href: "/admin/reports", label: "Reports", icon: "chart", title: "Reports", subtitle: "Platform performance and impact" },
    { href: "/admin/action-log", label: "Action Log", icon: "clock", title: "Action Log", subtitle: "Who did what, and when. Records cannot be changed or deleted" },
    { href: "/notifications", label: "Notifications", icon: "bell", title: "Notifications", subtitle: "Alerts that need your attention" },
]


// The side menu shows the links in groups, like the customer menu.
// Notifications are not here: the bell at the top of every page opens them
export type MenuSection = {
    title: string,
    items: MenuItem[],
}

function pick(menu: MenuItem[], hrefs: string[]): MenuItem[] {
    return hrefs.map((h) => menu.find((m) => m.href == h)).filter((m) => m != undefined)
}

export const merchantSections: MenuSection[] = [
    { title: "Dashboard", items: pick(merchantMenu, ["/merchant"]) },
    { title: "My store", items: pick(merchantMenu, ["/merchant/profile"]) },
    { title: "Products", items: pick(merchantMenu, ["/merchant/products", "/merchant/inventory", "/merchant/expiry", "/merchant/pricing", "/merchant/bundles"]) },
    { title: "Sales", items: pick(merchantMenu, ["/merchant/orders", "/merchant/donations"]) },
    { title: "Help", items: pick(merchantMenu, ["/complaints"]) },
]

export const adminSections: MenuSection[] = [
    { title: "Platform Overview", items: pick(adminMenu, ["/admin"]) },
    { title: "Reports and records", items: pick(adminMenu, ["/admin/reports", "/admin/action-log"]) },
    { title: "Verification", items: pick(adminMenu, ["/admin/users", "/admin/merchants", "/admin/organizations", "/admin/ekyc", "/admin/products", "/admin/advertisements"]) },
    { title: "Marketplace rules", items: pick(adminMenu, ["/admin/zones", "/admin/pricing", "/admin/purchase-limits", "/admin/expiry"]) },
    { title: "Orders and money", items: pick(adminMenu, ["/admin/orders", "/admin/payments", "/admin/refunds", "/admin/donations"]) },
    { title: "Support", items: pick(adminMenu, ["/admin/complaints"]) },
]

// Customer menu: a group with one link is shown as a plain link, like Home
export const customerSections: MenuSection[] = [
    { title: "Home", items: pick(userMenu, ["/customer"]) },
    { title: "Shop", items: pick([...userMenu, ...accountMenu], ["/customer/products", "/customer/bundles", "/customer/cart"]) },
    { title: "My orders", items: pick([...userMenu, ...accountMenu], ["/customer/orders", "/customer/payments", "/customer/refunds"]) },
    { title: "Give and grow", items: pick([...userMenu, ...accountMenu], ["/customer/donations", "/customer/organization", "/customer/advertisements", "/customer/become-merchant"]) },
    { title: "My account", items: pick([...userMenu, ...accountMenu], ["/customer/zone", "/customer/ekyc"]) },
    { title: "Help", items: pick(userMenu, ["/complaints"]) },
]


// The name in the browser tab: "Cart", or "My Orders #12" for the page of one item
export function pageName(item: MenuItem | undefined, pathname: string): string {

    if (pathname == "/customer/checkout") {
        return "Checkout"
    }

    const id = pathname.match(/\/(\d+)/)

    if (pathname.endsWith("/pay")) {
        return "Pay for order" + ((id) ? " #" + id[1] : "")
    }

    return (item?.label ?? "Page") + ((id) ? " #" + id[1] : "")
}
