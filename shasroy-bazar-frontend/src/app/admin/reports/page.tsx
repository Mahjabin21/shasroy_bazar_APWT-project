import { Suspense } from "react"
import axios from "axios"
import { cookies } from "next/headers"
import { API_URL, authHeader, getErrorMessage } from "@/lib/api"
import { Report, total } from "@/lib/report"
import { Advertisement, Order, Organization, Payment, Zone } from "@/lib/types"
import { countBy, paidOrders, perDay, sumBy } from "@/lib/chartData"
import StatCard from "@/components/StatCard"
import Bars from "@/components/Bars"
import LineChart from "@/components/LineChart"
import PieChart from "@/components/PieChart"
import { statusLabel } from "@/lib/chartColors"
import Message from "@/components/Message"
import ListState from "@/components/ListState"


// SSR: the report is fetched on the server on every request
export const instant = false

export default function AdminReportsPage() {
    return (
        <Suspense fallback={<div className="card"><ListState loading={true} count={0} emptyText="" /></div>}>
            <Reports />
        </Suspense>
    )
}


async function Reports() {

    const token = (await cookies()).get("token")?.value ?? ""

    let report: Report | null = null
    let orders: Order[] = []
    let payments: Payment[] = []
    let zones: Zone[] = []
    let organizations: Organization[] = []
    let ads: Advertisement[] = []
    let error: string = ""

    try {
        const response = await axios.get<Report>(API_URL + "/administrator/reports/summary", authHeader(token))
        report = response.data

        const o = await axios.get<Order[]>(API_URL + "/orders", authHeader(token))
        orders = o.data

        const pay = await axios.get<{ payments: Payment[] }>(API_URL + "/administrator/payments", { ...authHeader(token), params: { status: "Success" } })
        payments = pay.data.payments

        const z = await axios.get<Zone[]>(API_URL + "/service-zones", authHeader(token))
        zones = z.data

        const org = await axios.get<Organization[]>(API_URL + "/organizations", authHeader(token))
        organizations = org.data

        const a = await axios.get<Advertisement[]>(API_URL + "/advertisements", authHeader(token))
        ads = a.data
    }
    catch (err) {
        error = getErrorMessage(err)
    }

    // after an error some numbers are missing, and a wrong 0 is worse than no number
    if (report == null || error) {
        return (<Message error={error} />)
    }

    const paid = paidOrders(orders, payments)
    const salesByZone = sumBy(paid.map((o) => ({ label: zones.find((z) => z.zoneId == o.zone_id)?.zoneName ?? "Zone #" + o.zone_id, value: Number(o.total_amount) })))

    const cards = [
        { title: "Users by account", counts: report.users.byAccountStatus },
        { title: "Users by eKYC", counts: report.users.byEkycStatus },
        { title: "Merchants", counts: report.merchants },
        { title: "Product moderation", counts: report.products.byModerationStatus },
        { title: "Listings", counts: report.products.byListingStatus },
        { title: "Payments", counts: report.payments },
        { title: "Donations", counts: report.donations.byStatus },
        { title: "Complaints", counts: report.complaints },
        { title: "Organisations", counts: countBy(organizations.map((o) => o.organization_status)) },
        { title: "Advertisements", counts: countBy(ads.map((a) => a.ad_status)) },
    ]

    const impact = [
        { label: "Units collected by customers", value: Number(report.sales.unitsCollected) },
        { label: "Donated units allocated", value: Number(report.donations.unitsAllocatedOrHandedOver) },
        { label: "Donations made", value: total(report.donations.byStatus) },
        { label: "Listings removed for expiry", value: Number(report.expiryRemovals) },
    ]


    return (
        <div>
            <div className="mb-5">
                <p className="text-sm text-muted">All zones · generated {new Date(report.generatedAt).toLocaleString("en-GB", { timeZone: "Asia/Dhaka" })}</p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-5 mb-6">
                <StatCard label="Orders" value={total(report.orders)} />
                <StatCard label="Sales through platform" value={"Tk " + report.sales.grossSales} note={"After refunds. Refunded: Tk " + report.sales.refunded} />
                <StatCard label="Advertising revenue" value={"Tk " + report.advertisingRevenue} color="gold" />
                <StatCard label="Units saved from waste" value={Number(report.sales.unitsCollected) + Number(report.donations.unitsAllocatedOrHandedOver)} color="mint" />
            </div>

            <div className="mb-5">
                <LineChart title="Sales in the last 30 days" text="Paid orders in Tk, after refunds. Move over the line to see a day." unit="Tk" points={perDay(paid, 30, "sales")} />
            </div>

            <div className="grid grid-cols-1 xl:grid-cols-3 gap-5 mb-5">
                <Bars title="Sales by zone" text={(salesByZone.length == 0) ? "No sales yet." : "Paid orders after refunds, all time"} bars={salesByZone.map((z) => ({ ...z, note: "Tk " + z.value.toFixed(2) }))} />
                <Bars title="Orders by status" text="All orders" bars={Object.entries(report.orders).map(([name, value]) => ({ label: statusLabel(name), value: Number(value) }))} />
                <Bars title="Donation impact" text="All time" bars={impact} />
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                {
                    cards.map((c) => (
                        <PieChart key={c.title} title={c.title} counts={c.counts} />
                    ))
                }
            </div>
        </div>
    )
}
