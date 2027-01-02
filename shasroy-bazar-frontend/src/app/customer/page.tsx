"use client"

import { useEffect, useState } from "react"
import dynamic from "next/dynamic"
import useFetch from "@/hooks/useFetch"
import { statusCounts, completedTotals } from "@/lib/dashboardData"
import axios from "axios"
import Link from "next/link"
import Image from "next/image"
import { API_URL, authHeader, isNotFound } from "@/lib/api"
import { Order, Product, ProductSearchResult } from "@/lib/types"
import { addToCart } from "@/lib/cart"
import { categoryArt } from "@/lib/foodArt"
import { daysLeft } from "@/lib/dates"
import { percentOff } from "@/lib/prices"
import Hero from "@/components/Hero"
import ProductImage from "@/components/ProductImage"
import ProductCard from "@/components/ProductCard"

// at the bottom of the page, so its code is loaded after the rest
const DashboardBars = dynamic(() => import("@/components/DashboardBars"))


export default function CustomerDashboard() {

    let [ekycStatus, setEkycStatus] = useState<string>("loading...")
    let [zoneName, setZoneName] = useState<string>("loading...")
    let [zoneClosed, setZoneClosed] = useState<boolean>(false)
    const history = useFetch<Order[]>("/orders/my")
    const orders = history.data ?? []
    let [products, setProducts] = useState<Product[]>([])
    let [expiringSoon, setExpiringSoon] = useState<Product[]>([])

    useEffect(() => {
        // four separate requests, started together, so none of them waits for another
        async function loadEkyc() {
            try {
                const res = await axios.get<{ verificationStatus: string }>(API_URL + "/ekyc/status", authHeader())
                setEkycStatus(res.data.verificationStatus)
            }
            catch (err) {
                setEkycStatus((isNotFound(err)) ? "not submitted" : "unknown")
            }
        }

        async function loadZone() {
            try {
                const res = await axios.get<{ selectedZone: { zoneName: string, zoneStatus: string } | null }>(API_URL + "/users/selected-zone", authHeader())
                const zone = res.data.selectedZone
                setZoneName((zone) ? zone.zoneName : "not selected")
                setZoneClosed(zone != null && zone.zoneStatus != "active")
            }
            catch {
                setZoneName("unknown")
            }
        }

        // newest products (needs a selected zone)
        async function loadNewest() {
            try {
                const res = await axios.get<ProductSearchResult>(API_URL + "/products", { ...authHeader(), params: { limit: 50, sortBy: "createdAt", sortOrder: "DESC" } })
                setProducts(res.data.items)
            }
            catch {
                setProducts([])
            }
        }

        // its own request, because the first products to expire may not be among the newest ones
        async function loadExpiringSoon() {
            try {
                const res = await axios.get<ProductSearchResult>(API_URL + "/products", { ...authHeader(), params: { limit: 4, sortBy: "expiryDate", sortOrder: "ASC" } })
                setExpiringSoon(res.data.items)
            }
            catch {
                setExpiringSoon([])
            }
        }

        loadEkyc()
        loadZone()
        loadNewest()
        loadExpiringSoon()
    }, [])

    const categories = Array.from(new Set(products.map((p) => p.category))).slice(0, 4)

    // biggest discount in the zone, for the yellow badge
    const bestDiscount = Math.max(0, ...products.map(percentOff))

    // products the customer ordered before and that are still for sale
    const orderedIds = orders.flatMap((o) => o.items).map((item) => item.listing_id)
    const reorder = products.filter((p) => orderedIds.includes(p.listingId)).slice(0, 4)


    return (
        <div>
            {
                (zoneClosed) ? (
                    <p className="bg-gold-tint border border-gold-line text-gold-text font-medium rounded-xl p-4 mb-4">
                        Your zone {zoneName} is closed now. <Link href="/customer/zone" className="font-bold underline">Choose another zone</Link> to see products and place orders.
                    </p>
                ) : (<></>)
            }
            {
                (ekycStatus == "not submitted" || zoneName == "not selected") ? (
                    <p className="bg-gold-tint border border-gold-line text-gold-text font-medium rounded-xl p-4 mb-4">
                        To start shopping: {(ekycStatus == "not submitted") ? (<Link href="/customer/ekyc" className="font-bold underline">submit your eKYC</Link>) : (<></>)}
                        {(ekycStatus == "not submitted" && zoneName == "not selected") ? " and " : " "}
                        {(zoneName == "not selected") ? (<Link href="/customer/zone" className="font-bold underline">select a service zone</Link>) : (<></>)}.
                    </p>
                ) : (ekycStatus == "pending") ? (
                    <p className="bg-gold-tint border border-gold-line text-gold-text font-medium rounded-xl p-4 mb-4">Your eKYC is being reviewed. You can browse now; ordering and donating unlock after verification.</p>
                ) : (<></>)
            }

            <Hero title="Good food, kinder prices." text="Safe products close to their best-before date, from verified stores in your zone. Save money and waste less.">
                <Link href="/customer/products" className="btn btn-primary !min-h-12 !px-7">Shop now →</Link>
            </Hero>

            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4 mb-5">
                {
                    categories.map((c) => (
                        <CategoryTile key={c} name={c} text={categoryArt(c).text} image={categoryArt(c).image} href={"/customer/products?category=" + encodeURIComponent(c)} />
                    ))
                }
                <CategoryTile name="Bundles" text="Ready-made packs" image="/photos/bundle.webp" href="/customer/bundles" />
                <CategoryTile name="All products" text="Everything in your zone" image="/photos/all-products.webp" href="/customer/products" />
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 mb-5">
                <section className="relative overflow-hidden rounded-2xl bg-band text-white p-7 min-h-56">
                    <div className="absolute inset-y-0 right-0 w-1/2" aria-hidden="true">
                        <Image src="/photos/zone-deals.webp" alt="" fill sizes="(min-width: 1024px) 25vw, 50vw" className="photo object-cover" />
                        <span className="absolute inset-y-0 left-0 w-20 bg-gradient-to-r from-band to-transparent"></span>
                    </div>
                    <h2 className="relative font-serif text-3xl font-bold uppercase leading-tight !text-white">Zone <span className="block text-sun">deals</span></h2>
                    <p className="relative text-lg mt-2 mb-4">Lower prices,<br />every single day.</p>
                    <Link href="/customer/products" className="relative btn btn-gold-solid">Shop deals</Link>
                    {
                        (bestDiscount > 0) ? (
                            <p className="absolute right-3 top-3 sm:right-6 sm:top-5 size-24 rounded-full bg-sun text-[#1d2b1a] flex flex-col items-center justify-center leading-none font-bold text-xs">
                                UP TO <span className="font-serif text-3xl my-0.5">{bestDiscount}%</span> OFF
                            </p>
                        ) : (<></>)
                    }
                </section>

                <section className="relative overflow-hidden rounded-2xl bg-sage p-7 min-h-56">
                    <div className="absolute inset-y-0 right-0 w-1/2" aria-hidden="true">
                        <Image src="/photos/donation.webp" alt="" fill sizes="(min-width: 1024px) 25vw, 50vw" className="photo object-cover" />
                        <span className="absolute inset-y-0 left-0 w-20 bg-gradient-to-r from-sage to-transparent"></span>
                    </div>
                    <h2 className="relative font-serif text-3xl font-bold uppercase leading-tight">Give a meal</h2>
                    <p className="relative text-lg mt-2 mb-4 max-w-36 sm:max-w-56">Donate food to a verified organisation.</p>
                    <Link href="/customer/donations" className="relative btn btn-outline bg-surface">Donate now</Link>
                </section>
            </div>

            {
                (expiringSoon.length > 0) ? (
                    <section className="panel grid grid-cols-1 lg:grid-cols-[230px_1fr] gap-5">
                        <div>
                            <h2 className="panel-title">Save it today</h2>
                            <p className="text-base mt-2 mb-4">These reach their best-before date first.</p>
                            <Link href="/customer/products" className="btn btn-outline">View all</Link>
                        </div>
                        <div className="grid grid-cols-2 xl:grid-cols-4 gap-4">
                            {
                                expiringSoon.map((p) => (
                                    <Link key={p.listingId} href={"/customer/products/" + p.listingId} className="bg-surface rounded-xl p-2.5 hover:shadow-md transition-shadow">
                                        <ProductImage name={p.productName} category={p.category} url={p.productPhotoUrl} sizes="(min-width: 1024px) 16vw, 45vw" className="w-full h-28 bg-mint-soft" />
                                        <p className="font-bold mt-2 px-1">{p.productName}</p>
                                        <p className="flex items-center justify-between px-1 pb-1 mt-1">
                                            <span className="font-bold">৳{p.systemPrice}</span>
                                            <span className="rounded-md border border-primary text-primary text-xs font-semibold px-2 py-0.5">{(daysLeft(p.expiryDate) == 1) ? "1 day" : daysLeft(p.expiryDate) + " days"}</span>
                                        </p>
                                    </Link>
                                ))
                            }
                        </div>
                    </section>
                ) : (<></>)
            }

            <section className="panel">
                <div className="flex items-center justify-between mb-4">
                    <h2 className="panel-title">New in your zone</h2>
                    <Link href="/customer/products" className="link uppercase text-sm tracking-wide">View all</Link>
                </div>
                {(products.length == 0) ? (<p className="text-muted">No products to show yet. Check back soon or choose another zone.</p>) : (<></>)}
                <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-4">
                    {
                        products.slice(0, 6).map((p) => (
                            <ProductCard key={p.listingId} product={p} href={"/customer/products/" + p.listingId} />
                        ))
                    }
                </div>
            </section>

            {
                (reorder.length > 0) ? (
                    <section className="panel">
                        <div className="flex items-center justify-between mb-4">
                            <h2 className="panel-title">Quick reorder</h2>
                            <Link href="/customer/orders" className="link uppercase text-sm tracking-wide">My orders</Link>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                            {reorder.map((p) => (<ReorderCard key={p.listingId} product={p} />))}
                        </div>
                    </section>
                ) : (<></>)
            }

            <section className="my-6">
                <h2 className="panel-title mb-4">Your shopping history</h2>
                {history.loading ? <p role="status">Loading your orders...</p> : history.error ?
                    <div role="alert">{history.error} <button className="link" onClick={history.reload}>Retry</button></div> :
                    <div className="grid gap-5 md:grid-cols-2">
                        <DashboardBars title="Orders by status" note="All orders in your history" rows={statusCounts(orders)}
                            empty="Your first order will appear here." />
                        <DashboardBars title="Picked-up orders by month" money rows={completedTotals(orders, new Date())}
                            note="Order value before refunds, by month placed · Dhaka time"
                            empty="No picked-up orders placed in the last six months." />
                    </div>}
            </section>
        </div>
    )
}


function CategoryTile({ name, text, image, href }: { name: string, text: string, image: string, href: string }) {
    return (
        <Link href={href} className="flex flex-col text-center rounded-xl bg-cream overflow-hidden border border-transparent hover:border-primary">
            <span className="relative block h-28">
                <Image src={image} alt="" fill sizes="(min-width: 1024px) 16vw, 50vw" className="photo object-cover" />
            </span>
            <span className="font-serif text-lg font-bold leading-tight mt-3 px-2">{name}</span>
            <span className="text-sm text-ink/75 px-2 pb-3">{text}</span>
        </Link>
    )
}


function ReorderCard({ product }: { product: Product }) {

    let [added, setAdded] = useState<boolean>(false)

    return (
        <div className="flex items-center gap-3 bg-surface rounded-xl p-3">
            <ProductImage name={product.productName} category={product.category} url={product.productPhotoUrl} sizes="64px" className="size-16 bg-mint-soft" />
            <div className="min-w-0">
                <p className="font-bold truncate">{product.productName}</p>
                <p className="text-sm text-muted">৳{product.systemPrice} / {product.unit}</p>
            </div>
            <button className="btn btn-primary !min-h-9 !px-4 ml-auto" aria-label={"Add again: " + product.productName} onClick={() => {
                addToCart({ type: "listing", id: product.listingId, name: product.productName, price: Number(product.systemPrice), quantity: 1 })
                setAdded(true)
            }}>{(added) ? "Added ✓" : "Add"}</button>
        </div>
    )
}
