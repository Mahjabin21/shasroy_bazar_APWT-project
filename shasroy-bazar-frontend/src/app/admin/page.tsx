import { Suspense } from "react"
import axios from "axios"
import Link from "next/link"
import { cookies } from "next/headers"
import { API_URL, authHeader, getErrorMessage } from "@/lib/api"
import { Report, total } from "@/lib/report"
import { Merchant, Order, Organization, Advertisement, Product, Payment, ProductSearchResult } from "@/lib/types"
import { paidOrders, perDay, sumBy } from "@/lib/chartData"
import { daysLeft } from "@/lib/dates"
import StatCard from "@/components/StatCard"
import BarChart from "@/components/BarChart"
import Bars from "@/components/Bars"
import LineChart from "@/components/LineChart"
import ScatterChart from "@/components/ScatterChart"
import PieChart from "@/components/PieChart"
import Message from "@/components/Message"
import ListState from "@/components/ListState"

type PendingEkyc = {
    ekycId: number,
    userId: number,
    fullName: string,
    submittedAt: string,
}

type Request = {
    key: string,
    type: string,
    name: string,
    contact: string,
    href: string,
}


// SSR: everything is fetched on the server on every request, with the admin's login cookie
export const instant = false

export default function AdminDashboard() {
    return (
        <Suspense fallback={<div className="card"><ListState loading={true} count={0} emptyText="" /></div>}>
            <Dashboard />
        </Suspense>
    )
}


async function Dashboard() {

    const token = (await cookies()).get("token")?.value ?? ""

    let report: Report | null = null
    let merchants: Merchant[] = []
    let ekyc: PendingEkyc[] = []
    let organizations: Organization[] = []
    let ads: Advertisement[] = []
    let orders: Order[] = []
    let payments: Payment[] = []
    let products: Product[] = []
    let productCount: number = 0
    let error: string = ""

    try {
        // all eight requests start together: the page waits for the slowest one, not for the sum
        const [r, m, e, o, a, all, pay, p] = await Promise.all([
            axios.get<Report>(API_URL + "/administrator/reports/summary", authHeader(token)),
            axios.get<{ merchants: Merchant[] }>(API_URL + "/administrator/merchants/pending", authHeader(token)),
            axios.get<{ applications: PendingEkyc[] }>(API_URL + "/administrator/ekyc/pending", authHeader(token)),
            axios.get<Organization[]>(API_URL + "/organizations", authHeader(token)),
            axios.get<Advertisement[]>(API_URL + "/advertisements", authHeader(token)),
            axios.get<Order[]>(API_URL + "/orders", authHeader(token)),
            axios.get<{ payments: Payment[] }>(API_URL + "/administrator/payments", { ...authHeader(token), params: { status: "Success" } }),
            // the backend sends at most 100 products, so ask for the ones that expire first
            axios.get<ProductSearchResult>(API_URL + "/products", { ...authHeader(token), params: { limit: 100, sortBy: "expiryDate", sortOrder: "ASC" } }),
        ])

        report = r.data
        merchants = m.data.merchants
        ekyc = e.data.applications
        organizations = o.data
        ads = a.data
        orders = all.data
        payments = pay.data.payments
        products = p.data.items
        productCount = p.data.pagination.total
    }
    catch (err) {
        error = getErrorMessage(err)
    }

    const pendingOrgs = organizations.filter((o) => o.organization_status == "pending")
    const waiting = merchants.length + ekyc.length + pendingOrgs.length

    // the three kinds of verification in one table
    const requests: Request[] = [
        ...merchants.map((m) => ({ key: "m" + m.merchantId, type: "Merchant", name: m.businessName, contact: m.contactPhone, href: "/admin/merchants" })),
        ...ekyc.map((e) => ({ key: "u" + e.ekycId, type: "User", name: "#" + e.userId + " · " + e.fullName, contact: "Submitted " + new Date(e.submittedAt).toLocaleDateString("en-GB", { timeZone: "Asia/Dhaka" }), href: "/admin/ekyc" })),
        ...pendingOrgs.map((o) => ({ key: "o" + o.org_id, type: "Organisation", name: o.org_name, contact: o.contact_phone, href: "/admin/organizations" })),
    ]

    const typeColor: Record<string, string> = {
        "Merchant": "bg-gold-tint text-gold-text",
        "User": "bg-blue-100 text-blue-800",
        "Organisation": "bg-mint text-primary",
    }

    const openComplaints = (report) ? total(report.complaints) - Number(report.complaints["RESOLVED"] ?? 0) - Number(report.complaints["CLOSED"] ?? 0) : 0

    // every order status in the order it happens, also when it is 0
    const orderStatuses = ["Pending Payment", "Confirmed", "Preparing", "Ready for Pickup", "Picked Up", "Cancelled", "No Show"]

    const paid = paidOrders(orders, payments)

    // the 6 products that sold the most units
    const topProducts = sumBy(paid.flatMap((o) => o.items).map((i) => ({ label: i.item_name ?? "Unknown", value: i.quantity }))).slice(0, 6)

    // one dot for each live product
    const dots = products.map((p) => ({ name: p.productName, x: Math.max(daysLeft(p.expiryDate), 0), y: Number(p.quantityAvailable), urgent: daysLeft(p.expiryDate) <= 14 }))

    const queue = [
        { label: "Merchant verification", value: merchants.length, href: "/admin/merchants" },
        { label: "eKYC review", value: ekyc.length, href: "/admin/ekyc" },
        { label: "Organisation verification", value: pendingOrgs.length, href: "/admin/organizations" },
        { label: "Product listings", value: Number(report?.products.byModerationStatus["PENDING"] ?? 0), href: "/admin/products" },
        { label: "Advertisements", value: ads.filter((a) => a.ad_status == "pending").length, href: "/admin/advertisements" },
        { label: "Complaints", value: openComplaints, href: "/admin/complaints" },
    ]


    return (
        <div>
            <div className="flex flex-wrap items-center gap-4 mb-6">
                <div>
                    <h2 className="text-[28px] font-bold leading-tight">Welcome back, Admin</h2>
                    {(error) ? (<></>) : (<p className="text-base text-muted">{waiting} verification(s) are waiting for your review.</p>)}
                </div>
                <Link href="/admin/reports" className="btn btn-primary ml-auto">View report</Link>
            </div>

            <Message error={error} />

            {
                // after an error some numbers are missing, and a wrong 0 is worse than no number
                (report && !error) ? (
                    <>
                        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-5 mb-6">
                            <StatCard label="Total users" value={total(report.users.byAccountStatus)} />
                            <StatCard label="Total merchants" value={total(report.merchants)} />
                            <StatCard label="Total organisations" value={organizations.length} />
                            <StatCard label="Pending verifications" value={waiting} color="gold" />
                            <StatCard label="Open complaints" value={openComplaints} />
                        </div>

                        <div className="grid grid-cols-1 xl:grid-cols-[2fr_1fr] gap-5 mb-5">
                            <LineChart title="Sales per day" text="Last 14 days, in Tk, after refunds. Move over the line to see a day." unit="Tk" points={perDay(paid, 14, "sales")} />
                            <Bars title="Waiting for you" text="Click a row to open the page" bars={queue} />
                        </div>

                        <div className="grid grid-cols-1 xl:grid-cols-2 gap-5 mb-5">
                            <BarChart title="Orders per day" text="Last 14 days" bars={perDay(orders, 14, "orders")} />
                            <ScatterChart title="Stock and expiry" text={((productCount > products.length) ? "The " + products.length + " live products that expire first, of " + productCount + "." : "One dot is one live product.") + " Red dots high up are most likely to be wasted."}
                                xName="Days until expiry" yName="Units in stock" urgentName="14 days or less" normalName="More than 14 days" dots={dots} />
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 2xl:grid-cols-4 gap-5 mb-5">
                            <PieChart title="Users by eKYC" counts={report.users.byEkycStatus} href="/admin/users" />
                            <PieChart title="Product review" counts={report.products.byModerationStatus} href="/admin/products" />
                            <PieChart title="Payments" counts={report.payments} href="/admin/payments" />
                            <PieChart title="Complaints" counts={report.complaints} href="/admin/complaints" />
                        </div>

                        <div className="grid grid-cols-1 xl:grid-cols-2 gap-5 mb-5">
                            <Bars title="Orders by status" text="All orders" bars={orderStatuses.map((s) => ({ label: s, value: Number(report.orders[s] ?? 0) }))} />
                            <Bars title="Best-selling products" text={(topProducts.length == 0) ? "No sales yet." : "Units sold, all time"} bars={topProducts} />
                        </div>

                        <div className="table-box">
                            <h2 className="text-xl font-bold px-6 py-5">Recent verification requests</h2>
                            <table className="table">
                                <thead>
                                    <tr><th>Type</th><th>Name / ID</th><th>Contact</th><th>Action</th></tr>
                                </thead>
                                <tbody>
                                    {
                                        requests.slice(0, 8).map((r) => (
                                            <tr key={r.key}>
                                                <td><span className={"rounded-full text-xs font-semibold px-2.5 py-1 " + typeColor[r.type]}>{r.type}</span></td>
                                                <td className="font-semibold">{r.name}</td>
                                                <td className="text-muted">{r.contact}</td>
                                                <td><Link href={r.href} className="btn btn-mint">Review</Link></td>
                                            </tr>
                                        ))
                                    }
                                </tbody>
                            </table>
                            {(requests.length == 0) ? (<p className="text-muted p-6">Nothing is waiting.</p>) : (<></>)}
                        </div>
                    </>
                ) : (<></>)
            }
        </div>
    )
}
