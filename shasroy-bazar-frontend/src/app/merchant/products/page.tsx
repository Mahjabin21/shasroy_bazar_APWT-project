"use client"
import Pagination from "@/components/Pagination"
import ConfirmModal from "@/components/ConfirmModal"
import usePages from "@/hooks/usePages"
import useSend from "@/hooks/useSend"
import useFetch from "@/hooks/useFetch"
import { useToast } from "@/components/Toast"

import { useState } from "react"
import axios from "axios"
import Link from "next/link"
import { useSearchParams } from "next/navigation"
import { API_URL, authHeader } from "@/lib/api"
import { Product } from "@/lib/types"
import { salePrice } from "@/lib/prices"
import StatusBadge from "@/components/StatusBadge"
import Message from "@/components/Message"
import ProductImage from "@/components/ProductImage"
import Tabs from "@/components/Tabs"
import Icon from "@/components/Icon"
import AddProduct from "./AddProduct"


export default function MerchantProductsPage() {

    const {data, error, loading, reload} = useFetch<Product[]>("/products/my")
    const products = data ?? []
    let [tab, setTab] = useState<string>("All")
    let [category, setCategory] = useState<string>("")
    const [target, setTarget] = useState<Product | null>(null)
    const {send, sending, error: removeError, clearError} = useSend()
    const toast = useToast()

    // removed and suspended come first: the review result no longer matters then
    function statusOf(p: Product): string {
        return (p.listingStatus != "ACTIVE" || p.moderationStatus == "APPROVED") ? p.listingStatus : p.moderationStatus
    }

    async function removeProduct(p: Product) {
        if (await send(() => axios.delete(API_URL + "/products/" + p.listingId, authHeader()))) {
            toast(p.productName + " was removed.")
            setTarget(null)
            reload()
        }
    }

    const categories = Array.from(new Set(products.map((p) => p.category)))

    let shown = products.filter((p) => category == "" || p.category == category)

    if (tab == "Live") {
        shown = shown.filter((p) => p.moderationStatus == "APPROVED" && p.listingStatus == "ACTIVE")
    }
    else if (tab == "In review") {
        shown = shown.filter((p) => p.moderationStatus == "PENDING" && p.listingStatus != "REMOVED")
    }
    else if (tab == "Out of stock") {
        shown = shown.filter((p) => Number(p.quantityAvailable) == 0 && p.listingStatus != "REMOVED")
    }


    const pager = usePages(shown, 10)

    // the product that a notification asks for can be on a later page
    const itemId = Number(useSearchParams().get("item"))
    const place = shown.findIndex((p) => p.listingId == itemId)

    return (
        <div>
            <div className="overflow-x-auto mb-3"><Pagination page={pager.page} totalPages={pager.totalPages} onChange={pager.setPage} /></div>
            <Message error={error} />
            {(place >= 0) ? (<button hidden data-item-open={itemId} onClick={() => pager.setPage(Math.floor(place / 10) + 1)}>Show product</button>) : (<></>)}
            {target && <ConfirmModal title={"Remove " + target.productName + "?"} text="Customers will no longer see it." confirmText="Remove" error={removeError} sending={sending} onClose={() => setTarget(null)} onConfirm={() => removeProduct(target)} />}

            <div className="grid grid-cols-1 xl:grid-cols-[1fr_400px] gap-6 items-start">
                {/* as high as the screen while loading, so the form below does not jump */}
                <div className={"table-box" + ((loading && !data) ? " min-h-screen" : "")}>
                    <div className="flex flex-wrap items-center gap-3 px-6 py-4">
                        <h2 className="text-xl font-bold mr-auto">All products ({products.length})</h2>
                        <Tabs options={["All", "Live", "In review", "Out of stock"]} value={tab} onChange={setTab} />
                        <select className="input font-semibold" value={category} onChange={(e) => setCategory(e.target.value)}>
                            <option value="">Category: All</option>
                            {categories.map((c) => (<option key={c}>{c}</option>))}
                        </select>
                    </div>

                    <table className="table">
                        <thead>
                            <tr><th>Product</th><th>Category</th><th>Price</th><th>Sale price</th><th>Stock</th><th>Expiry</th><th>Status</th><th>Actions</th></tr>
                        </thead>
                        <tbody>
                            {
                                pager.shown.map((p) => (
                                    <tr key={p.listingId} data-item={p.listingId}>
                                        <td>
                                            <span className="flex items-center gap-2.5">
                                                <ProductImage name={p.productName} category={p.category} url={p.productPhotoUrl} />
                                                <span>
                                                    <span className="block font-semibold">{p.productName}</span>
                                                    <span className="block text-xs text-muted">per {p.unit}</span>
                                                </span>
                                            </span>
                                            {(p.reviewReason && !(p.moderationStatus == "APPROVED" && p.listingStatus == "ACTIVE")) ? (<span className="block text-xs text-danger mt-1">Note: {p.reviewReason}</span>) : (<></>)}

{(p.systemPrice == null && p.listingStatus != "REMOVED") ? (<span className="block text-xs text-gold-text mt-1">Waiting for a market price</span>) : (<></>)}
                                        </td>
                                        <td className="text-muted">{p.category}</td>
                                        <td className="font-semibold whitespace-nowrap">Tk {p.merchantOriginalPrice}</td>
                                        <td className="font-semibold text-primary whitespace-nowrap">{salePrice(p)}</td>
                                        <td>{Number(p.quantityAvailable)}</td>
                                        <td className="text-muted whitespace-nowrap">{p.expiryDate}</td>
                                        <td><StatusBadge status={statusOf(p)} /></td>
                                        <td>
                                            {
                                                (p.listingStatus == "REMOVED") ? (<></>) : (
                                                    <span className="flex gap-2">
                                                        <Link href={"/merchant/products/" + p.listingId} className="btn-icon" aria-label={"Edit " + p.productName} title="Edit"><Icon name="edit" size={18} /></Link>
                                                        <button className="btn-icon" aria-label={"Remove " + p.productName} title="Remove" disabled={sending} onClick={() => { clearError(); setTarget(p) }}><Icon name="trash" size={18} /></button>
                                                    </span>
                                                )
                                            }
                                        </td>
                                    </tr>
                                ))
                            }
                        </tbody>
                    </table>
                    <p className="text-muted px-6 py-4">{(loading) ? "Loading..." : "Showing " + pager.shown.length + " of " + shown.length}</p>
                </div>

                <AddProduct onCreated={reload} />
            </div>
        </div>
    )
}
