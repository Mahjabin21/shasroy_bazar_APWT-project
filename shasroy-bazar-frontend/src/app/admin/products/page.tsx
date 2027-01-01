"use client"

import { useEffect, useState } from "react"
import axios from "axios"
import Link from "next/link"
import { API_URL, authHeader, getErrorMessage } from "@/lib/api"
import { Product, ProductSearchResult } from "@/lib/types"
import { salePrice } from "@/lib/prices"
import StatusBadge from "@/components/StatusBadge"
import Message from "@/components/Message"
import ProductImage from "@/components/ProductImage"
import StatCard from "@/components/StatCard"
import Tabs from "@/components/Tabs"
import DaysLeft from "@/components/DaysLeft"

export type PendingProduct = Product & {
    merchant: {
        businessName: string,
    },
}

export type PriceCalculation = {
    calculationId: number,
    referenceSource: string,
    referencePrice: string,
    discountPercent: string,
    calculatedPrice: string,
    calculatedAt: string,
    // the market price that was used, empty for a price on the pack
    reference: {
        sourceName: string,
        priceDate: string,
        isOld: boolean,
    } | null,
}


// where the price of a calculation comes from, in words
function sourceText(c: PriceCalculation): string {
    if (c.referenceSource == "MRP") {
        return "Price on the pack (MRP)"
    }
    if (c.reference) {
        return c.reference.sourceName + ", " + c.reference.priceDate
    }
    return (c.referenceSource == "MERCHANT_ORIGINAL_PRICE") ? "The merchant's own price (old rule)" : "Market price"
}


export default function AdminProductsPage() {

    let [pending, setPending] = useState<PendingProduct[]>([])
    let [products, setProducts] = useState<Product[]>([])
    let [total, setTotal] = useState<number>(0)
    let [search, setSearch] = useState<string>("")
    let [query, setQuery] = useState<string>("")
    let [calc, setCalc] = useState<{ listingId: number, rows: PriceCalculation[] } | null>(null)
    let [tab, setTab] = useState<string>("New listings")
    let [reload, setReload] = useState<number>(0)
    let [success, setSuccess] = useState<string>("")
    let [error, setError] = useState<string>("")
    let [sending, setSending] = useState<boolean>(false)

    useEffect(() => {
        async function loadData() {
            try {
                const p = await axios.get<{ products: PendingProduct[] }>(API_URL + "/administrator/products/pending", authHeader())
                // a listing that is already removed needs no review
                setPending(p.data.products.filter((x) => x.listingStatus != "REMOVED"))

                const params: Record<string, string | number> = { limit: 100 }
                if (query) params.q = query

                const all = await axios.get<ProductSearchResult>(API_URL + "/products", { ...authHeader(), params: params })
                setProducts(all.data.items)
                setTotal(all.data.pagination.total)
            }
            catch (err) {
                setError(getErrorMessage(err))
            }
        }

        loadData()
    }, [reload, query])

    async function run(action: () => Promise<unknown>, message: string) {
        setSuccess("")
        setError("")
        setSending(true)

        try {
            await action()
            setSuccess(message)
            setReload(reload + 1)
        }
        catch (err) {
            setError(getErrorMessage(err))
        }
        finally {
            setSending(false)
        }
    }

    function withReason(label: string, action: (reason: string) => Promise<unknown>, message: string) {
        const reason = window.prompt("Reason to " + label + ":")

        if (reason == null) {
            return
        }
        if (reason.trim().length == 0) {
            setError("A reason is required.")
            return
        }
        run(() => action(reason.trim()), message)
    }

    async function showPricing(listingId: number) {
        try {
            const res = await axios.get<PriceCalculation[]>(API_URL + "/pricing/calculations/listing/" + listingId, authHeader())
            setCalc({ listingId: listingId, rows: res.data })
        }
        catch (err) {
            setError(getErrorMessage(err))
        }
    }


    return (
        <div>
            <Message success={success} error={error} />

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 mb-6">
                <StatCard label="Pending listings" value={pending.length} color="gold" />
                <StatCard label={(query) ? "Live listings found" : "Live listings in stock"} value={total} color="mint" />
            </div>

            {
                (calc) ? (
                    <div className="card p-6 mb-6">
                        <div className="flex items-center mb-2">
                            <h2 className="card-title">Price calculations for listing #{calc.listingId}</h2>
                            <button className="btn btn-white ml-auto" onClick={() => setCalc(null)}>Close</button>
                        </div>
                        {
                            calc.rows.map((c) => (
                                <p key={c.calculationId} className="border-b border-line last:border-0 py-2.5">
                                    {sourceText(c)}: Tk {c.referencePrice} − {Number(c.discountPercent)}% = <b>Tk {c.calculatedPrice}</b> ({new Date(c.calculatedAt).toLocaleString()})
                                    {(c.reference?.isOld) ? (<span className="block text-sm font-semibold text-gold-text">This market price is older than 7 days. Check it on the Pricing page.</span>) : (<></>)}
                                </p>
                            ))
                        }
                    </div>
                ) : (<></>)
            }

            <div className="table-box">
                <div className="flex flex-wrap items-center gap-3 px-6 py-4">
                    <h2 className="text-xl font-bold mr-auto">{(tab == "Live") ? "Live listings" : "Listings to review"}</h2>
                    <Tabs options={["New listings", "Live"]} value={tab} onChange={setTab} />
                    {
                        (tab == "Live") ? (
                            <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); setQuery(search.trim()) }}>
                                <input className="input" type="text" placeholder="Search by name" value={search} onChange={(e) => setSearch(e.target.value)}></input>
                                <input className="btn btn-mint" type="submit" value="Search"></input>
                            </form>
                        ) : (<></>)
                    }
                </div>

                {
                    (tab == "Live") ? (
                        <table className="table">
                            <thead>
                                <tr><th>Product</th><th>Merchant</th><th>Category</th><th>Stock</th><th>Price</th><th>Expiry</th><th>Status</th><th>Action</th></tr>
                            </thead>
                            <tbody>
                                {
                                    products.map((p) => (
                                        <tr key={p.listingId}>
                                            <td>
                                                <span className="flex items-center gap-2.5">
                                                    <ProductImage name={p.productName} category={p.category} url={p.productPhotoUrl} />
                                                    <span><span className="block font-semibold">{p.productName}</span><span className="block text-xs text-muted">#{p.listingId}</span></span>
                                                </span>
                                            </td>
                                            <td className="text-muted">#{p.merchantId}</td>
                                            <td className="text-muted">{p.category}</td>
                                            <td>{Number(p.quantityAvailable)} {p.unit}</td>
                                            <td className="font-semibold whitespace-nowrap">{salePrice(p)}</td>
                                            <td className="text-muted whitespace-nowrap">{p.expiryDate}</td>
                                            <td><StatusBadge status={p.listingStatus} /></td>
                                            <td>
                                                <span className="flex gap-2">
                                                    <button className="btn btn-white" onClick={() => showPricing(p.listingId)}>Pricing</button>
                                                    <button className="btn btn-gold" disabled={sending} onClick={() => withReason("suspend",
                                                        (reason) => axios.patch(API_URL + "/administrator/products/" + p.listingId + "/suspend", { reason: reason }, authHeader()),
                                                        p.productName + " suspended."
                                                    )}>Suspend</button>
                                                    <button className="btn btn-danger" disabled={sending} onClick={() => withReason("remove",
                                                        (reason) => axios.patch(API_URL + "/administrator/products/" + p.listingId + "/remove", { reason: reason }, authHeader()),
                                                        p.productName + " removed."
                                                    )}>Remove</button>
                                                </span>
                                            </td>
                                        </tr>
                                    ))
                                }
                            </tbody>
                        </table>
                    ) : (
                        <table className="table">
                            <thead>
                                <tr><th>Product</th><th>Merchant</th><th>Category</th><th>Their price</th><th>System price</th><th>Expiry</th><th>Photos</th><th>Action</th></tr>
                            </thead>
                            <tbody>
                                {
                                    pending.map((p) => (
                                        <tr key={p.listingId}>
                                            <td>
                                                <span className="flex items-center gap-2.5">
                                                    <ProductImage name={p.productName} category={p.category} url={p.productPhotoUrl} />
                                                    <span><span className="block font-semibold">{p.productName}</span><span className="block text-xs text-muted">{Number(p.quantityAvailable)} {p.unit} · {p.description}</span></span>
                                                </span>
                                            </td>
                                            <td className="text-muted">{p.merchant.businessName}</td>
                                            <td className="text-muted">{p.category}</td>
                                            <td className="whitespace-nowrap">Tk {p.merchantOriginalPrice}</td>
                                            <td className="whitespace-nowrap">
                                                <span className="font-semibold text-primary">{salePrice(p)}</span>
                                                {(p.mrp) ? (<span className="block text-xs text-muted">MRP Tk {p.mrp}</span>) : (<></>)}
                                                {(p.systemPrice == null) ? (<Link href="/admin/pricing" className="link block text-xs">Add a market price</Link>) : (<></>)}
                                            </td>
                                            <td><DaysLeft expiryDate={p.expiryDate} /></td>
                                            <td>
                                                <a href={p.expiryPhotoUrl} target="_blank" className="link block">Expiry photo</a>
                                                {(p.productPhotoUrl) ? (<a href={p.productPhotoUrl} target="_blank" className="link block">Product photo</a>) : (<></>)}
                                                {(p.mrpPhotoUrl) ? (<a href={p.mrpPhotoUrl} target="_blank" className="link block">MRP photo</a>) : (<></>)}
                                            </td>
                                            <td>
                                                <span className="flex gap-2">
                                                    {(p.systemPrice != null) ? (<button className="btn btn-white" onClick={() => showPricing(p.listingId)}>Pricing</button>) : (<></>)}
                                                    <button className="btn btn-mint" disabled={sending || p.systemPrice == null} onClick={() => run(
                                                        () => axios.patch(API_URL + "/administrator/products/" + p.listingId + "/approve", {}, authHeader()),
                                                        p.productName + " approved."
                                                    )}>Approve</button>
                                                    <button className="btn btn-danger" disabled={sending} onClick={() => withReason("reject",
                                                        (reason) => axios.patch(API_URL + "/administrator/products/" + p.listingId + "/reject", { reason: reason }, authHeader()),
                                                        p.productName + " rejected."
                                                    )}>Reject</button>
                                                </span>
                                            </td>
                                        </tr>
                                    ))
                                }
                            </tbody>
                        </table>
                    )
                }
                {(tab == "Live" && total > products.length) ? (<p className="text-muted p-6">Showing the newest {products.length} of {total}. Search by name to find the others.</p>) : (<></>)}
                {(tab != "Live" && pending.length == 0) ? (<p className="text-muted p-6">No listings to review.</p>) : (<></>)}
            </div>

            <RestoreListing onDone={(msg) => { setSuccess(msg); setReload(reload + 1) }} onError={setError} />
        </div>
    )
}


// Suspended listings are hidden from search, so they are restored by id
function RestoreListing({ onDone, onError }: { onDone: (msg: string) => void, onError: (msg: string) => void }) {

    let [listingId, setListingId] = useState<string>("")

    async function restore() {
        if (!/^\d+$/.test(listingId)) {
            onError("Enter a listing id number.")
            return
        }

        try {
            await axios.patch(API_URL + "/administrator/products/" + listingId + "/restore", {}, authHeader())
            onDone("Listing #" + listingId + " restored.")
            setListingId("")
        }
        catch (err) {
            onError(getErrorMessage(err))
        }
    }

    return (
        <div className="flex items-center gap-2 mt-6">
            <span className="font-semibold">Restore a suspended listing:</span>
            <input className="input w-32" type="text" placeholder="Listing id" value={listingId} onChange={(e) => setListingId(e.target.value)}></input>
            <button className="btn btn-primary" onClick={restore}>Restore</button>
        </div>
    )
}
