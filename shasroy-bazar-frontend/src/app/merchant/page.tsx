"use client"

import dynamic from "next/dynamic"
import Link from "next/link"
import useFetch from "@/hooks/useFetch"
import { Merchant, Order, Product } from "@/lib/types"
import StatusBadge from "@/components/StatusBadge"
import Message from "@/components/Message"
import StatCard from "@/components/StatCard"
import DashboardBars from "@/components/DashboardBars"
import { stockCounts } from "@/lib/dashboardData"
import DaysLeft from "@/components/DaysLeft"
import ListState from "@/components/ListState"
import { daysLeft } from "@/lib/dates"

// lower on the page, so its code is loaded after the rest. The empty box keeps the place of the chart
const SalesChart = dynamic(() => import("@/components/SalesChart"), { loading: () => <div className="h-62"></div> })


export default function MerchantDashboard() {

    // three separate requests: when one fails, the other parts of the page still work
    const profile = useFetch<{ merchant: Merchant }>("/merchants/profile")
    const prod = useFetch<Product[]>("/products/my")
    const ord = useFetch<Order[]>("/orders/merchant/my")

    const merchant = profile.data?.merchant
    const orders = ord.data ?? []

    // a removed product is no longer sold, so it needs no stock or expiry alert
    const products = (prod.data ?? []).filter((p) => p.listingStatus != "REMOVED")

    // a number that is not loaded is shown as "...", because 0 would be wrong
    const show = (data: unknown, value: string | number) => (data) ? value : "..."

    // money the store has earned: paid orders that were not cancelled
    const paid = orders.filter((o) => ["Confirmed", "Preparing", "Ready for Pickup", "Picked Up"].includes(o.order_status))
    const sales = paid.reduce((sum, o) => sum + Number(o.total_amount), 0)
    const lowStock = products.filter((p) => Number(p.quantityAvailable) < 10)
    const nearExpiry = products
        .filter((p) => daysLeft(p.expiryDate) <= 14)
        .sort((x, y) => daysLeft(x.expiryDate) - daysLeft(y.expiryDate))

    return (
        <div>
            <Message error={profile.error} />

            <div className="flex flex-wrap items-center gap-4 mb-6">
                <div>
                    <h2 className="text-[28px] font-bold leading-tight">Welcome back{(merchant) ? ", " + merchant.businessName : ""}</h2>
                    <p className="text-base text-muted">Here is how your store is doing.</p>
                </div>
                <Link href="/merchant/products" className="btn btn-primary ml-auto">+ Add product</Link>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-5 mb-6">
                <StatCard label="Total products" value={show(prod.data, products.length)} />
                <StatCard label="Total orders" value={show(ord.data, orders.length)} />
                <StatCard label="Total sales" value={show(ord.data, "Tk " + sales.toFixed(2))} color="gold" note="Before refunds" />
                <StatCard label="Low stock items" value={show(prod.data, lowStock.length)} />
            </div>

            <div className="mb-6">
                {prod.loading ? <p role="status">Loading inventory...</p> : prod.error ?
                    <div role="alert">{prod.error} <button className="link" onClick={prod.reload}>Retry</button></div> :
                    <DashboardBars title="Listings by stock level" note="Number of listings, excluding removed products"
                        rows={stockCounts(products)} empty="Add a listing to see stock levels." />}
            </div>

            <div className="grid grid-cols-1 xl:grid-cols-3 gap-5 mb-6">
                <div className="card p-6 xl:col-span-2">
                    <div className="flex items-center justify-between mb-4">
                        <h3 className="card-title">Sales overview</h3>
                        <span className="rounded-full bg-mint text-primary text-xs font-semibold px-2.5 py-1">Last 14 days</span>
                    </div>
                    <SalesChart orders={orders} />
                </div>

                <div className="card p-6">
                    <div className="flex items-center justify-between mb-2">
                        <h3 className="card-title">Recent orders</h3>
                        <Link href="/merchant/orders" className="link text-sm">View all</Link>
                    </div>
                    <ListState loading={ord.loading} error={ord.error} count={orders.length} emptyText="No orders yet." onRetry={ord.reload} />
                    {
                        orders.slice(0, 4).map((o) => (
                            <div key={o.order_id} className="flex items-center justify-between border-b border-line last:border-0 py-3">
                                <div>
                                    <p className="font-semibold">#{o.order_id}</p>
                                    <p className="text-sm text-muted">Pickup · {o.items.length} item(s) · Tk {o.total_amount}</p>
                                </div>
                                <StatusBadge status={o.order_status} />
                            </div>
                        ))
                    }
                </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
                <div className="card p-6">
                    <div className="flex items-center justify-between mb-2">
                        <h3 className="card-title">Low stock alerts</h3>
                        <Link href="/merchant/inventory" className="link text-sm">Inventory</Link>
                    </div>
                    <ListState loading={prod.loading} error={prod.error} count={lowStock.length} emptyText="Every product has enough stock." onRetry={prod.reload} />
                    {
                        lowStock.slice(0, 4).map((p) => (
                            <div key={p.listingId} className="flex justify-between border-b border-line last:border-0 py-3">
                                <span>{p.productName}</span>
                                <span className="font-semibold text-danger">{(Number(p.quantityAvailable) == 0) ? "Out of stock" : Number(p.quantityAvailable) + " left"}</span>
                            </div>
                        ))
                    }
                </div>

                <div className="card p-6">
                    <div className="flex items-center justify-between mb-2">
                        <h3 className="card-title">Near expiry</h3>
                        <Link href="/merchant/expiry" className="link text-sm">Expiry</Link>
                    </div>
                    <ListState loading={prod.loading} error={prod.error} count={nearExpiry.length} emptyText="Nothing expires in the next 14 days." onRetry={prod.reload} />
                    {
                        nearExpiry.slice(0, 4).map((p) => (
                            <div key={p.listingId} className="flex justify-between items-center border-b border-line last:border-0 py-3">
                                <span>{p.productName}</span>
                                <DaysLeft expiryDate={p.expiryDate} />
                            </div>
                        ))
                    }
                </div>

                <div className="card p-6">
                    <h3 className="card-title mb-3">Quick actions</h3>
                    <div className="flex flex-wrap gap-3">
                        <Link href="/merchant/products" className="btn btn-mint">Add product</Link>
                        <Link href="/merchant/bundles" className="btn btn-mint">Create bundle</Link>
                        <Link href="/merchant/inventory" className="btn btn-mint">Update stock</Link>
                        <Link href="/merchant/donations" className="btn btn-mint">Donate items</Link>
                        <Link href="/merchant/orders" className="btn btn-gold w-full">Confirm a pickup</Link>
                    </div>
                </div>
            </div>
        </div>
    )
}
