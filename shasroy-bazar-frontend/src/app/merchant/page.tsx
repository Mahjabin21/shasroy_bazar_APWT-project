"use client"

import { useEffect, useState } from "react"
import axios from "axios"
import Link from "next/link"
import { API_URL, authHeader, getErrorMessage } from "@/lib/api"
import { Merchant, Order, Product } from "@/lib/types"
import StatusBadge from "@/components/StatusBadge"
import Message from "@/components/Message"
import StatCard from "@/components/StatCard"
import SalesChart from "@/components/SalesChart"
import DaysLeft from "@/components/DaysLeft"
import { daysLeft } from "@/lib/dates"


export default function MerchantDashboard() {

    let [merchant, setMerchant] = useState<Merchant | null>(null)
    let [products, setProducts] = useState<Product[]>([])
    let [orders, setOrders] = useState<Order[]>([])
    let [error, setError] = useState<string>("")

    useEffect(() => {
        async function loadData() {
            try {
                const profile = await axios.get<{ merchant: Merchant }>(API_URL + "/merchants/profile", authHeader())
                setMerchant(profile.data.merchant)

                const prod = await axios.get<Product[]>(API_URL + "/products/my", authHeader())
                setProducts(prod.data)

                const ord = await axios.get<Order[]>(API_URL + "/orders/merchant/my", authHeader())
                setOrders(ord.data)
            }
            catch (err) {
                setError(getErrorMessage(err))
            }
        }

        loadData()
    }, [])

    // money the store has earned: paid orders that were not cancelled
    const paid = orders.filter((o) => ["Confirmed", "Preparing", "Ready for Pickup", "Picked Up"].includes(o.order_status))
    const sales = paid.reduce((sum, o) => sum + Number(o.total_amount), 0)
    const lowStock = products.filter((p) => Number(p.quantityAvailable) < 10)
    const nearExpiry = products
        .filter((p) => daysLeft(p.expiryDate) <= 14)
        .sort((x, y) => daysLeft(x.expiryDate) - daysLeft(y.expiryDate))

    return (
        <div>
            <Message error={error} />

            <div className="flex flex-wrap items-center gap-4 mb-6">
                <div>
                    <h2 className="text-[28px] font-bold leading-tight">Welcome back, {merchant?.businessName}</h2>
                    <p className="text-[15px] text-muted">Here is how your store is doing.</p>
                </div>
                <Link href="/merchant/products" className="btn btn-primary ml-auto">+ Add product</Link>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-5 mb-6">
                <StatCard label="Total products" value={products.length} />
                <StatCard label="Total orders" value={orders.length} />
                <StatCard label="Total sales" value={"Tk " + sales.toFixed(2)} color="gold" note="Before refunds" />
                <StatCard label="Low stock items" value={lowStock.length} />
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
                        <Link href="/merchant/orders" className="link text-[13px]">View all</Link>
                    </div>
                    {(orders.length == 0) ? (<p className="text-muted">No orders yet.</p>) : (<></>)}
                    {
                        orders.slice(0, 4).map((o) => (
                            <div key={o.order_id} className="flex items-center justify-between border-b border-line last:border-0 py-3">
                                <div>
                                    <p className="font-semibold">#{o.order_id}</p>
                                    <p className="text-[13px] text-muted">Pickup · {o.items.length} item(s) · Tk {o.total_amount}</p>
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
                        <Link href="/merchant/inventory" className="link text-[13px]">Inventory</Link>
                    </div>
                    {(lowStock.length == 0) ? (<p className="text-muted">Every product has enough stock.</p>) : (<></>)}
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
                        <Link href="/merchant/expiry" className="link text-[13px]">Expiry</Link>
                    </div>
                    {(nearExpiry.length == 0) ? (<p className="text-muted">Nothing expires in the next 14 days.</p>) : (<></>)}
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
