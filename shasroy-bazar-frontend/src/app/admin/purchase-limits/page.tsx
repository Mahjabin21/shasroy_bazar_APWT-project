"use client"
import { useState } from "react"
import axios from "axios"
import { API_URL, authHeader } from "@/lib/api"
import { ProductSearchResult } from "@/lib/types"
import Message from "@/components/Message"
import ListState from "@/components/ListState"
import ConfirmModal from "@/components/ConfirmModal"
import { useToast } from "@/components/Toast"
import useFetch from "@/hooks/useFetch"
import useSend from "@/hooks/useSend"
import useDebounce from "@/hooks/useDebounce"

export type PurchaseLimit = {
    purchase_limit_id: number,
    listing_id: number,
    product_name: string,
    max_quantity: number,
    period_type: string,
    created_at: string,
}

export type FormData = {
    listing_id: number,
    max_quantity: number,
    period_type: string,
}

const periodNames: Record<string, string> = { daily: "day", weekly: "week", monthly: "month" }


export default function PurchaseLimitsPage() {

    const showToast = useToast()
    const { sending, error: sendError, send, clearError } = useSend()

    let [formData, setFormData] = useState<FormData>({ listing_id: 0, max_quantity: 5, period_type: "daily" })
    let [formError, setFormError] = useState<string>("")
    let [removing, setRemoving] = useState<PurchaseLimit | null>(null)
    let [search, setSearch] = useState<string>("")

    const word = useDebounce(search).trim()

    const list = useFetch<PurchaseLimit[]>("/purchase-limits")
    const limits = list.data ?? []

    // the backend sends at most 100 products, the search box finds the others
    const productList = useFetch<ProductSearchResult>("/products", (word) ? { limit: "100", q: word } : { limit: "100" })
    const products = productList.data?.items ?? []

    // a search can hide the chosen product: then nothing is chosen
    const chosen = products.find((p) => p.listingId == formData.listing_id)

    async function setLimit() {
        setFormError("")
        clearError()

        if (chosen == undefined || !Number.isInteger(formData.max_quantity) || formData.max_quantity < 1) {
            setFormError("Choose a product and a whole-number limit of at least 1.")
            return
        }

        const ok = await send(() => axios.post(API_URL + "/purchase-limits/set-limit", formData, authHeader()))

        if (ok) {
            showToast("Limit saved for " + chosen.productName + ".")
            list.reload()
        }
    }

    async function deleteLimit(limit: PurchaseLimit) {
        const ok = await send(() => axios.delete(API_URL + "/purchase-limits/" + limit.purchase_limit_id, authHeader()))

        if (ok) {
            showToast("Limit removed for " + limit.product_name + ".")
            setRemoving(null)
            list.reload()
        }
    }


    return (
        <div>
            <p className="text-muted mb-6">Limit how much one customer can buy of a product in a period, so stock is shared fairly.</p>

            <Message error={formError || ((removing) ? "" : sendError) || productList.error} />

            {
                (removing) ? (
                    <ConfirmModal title={"Remove the limit of " + removing.product_name + "?"} text="Customers can then buy as much of it as they want."
                        confirmText="Remove limit" sending={sending} error={sendError}
                        onConfirm={() => deleteLimit(removing)}
                        onClose={() => { setRemoving(null); clearError() }} />
                ) : (<></>)
            }

            <div className="flex flex-wrap gap-2 items-center card p-4 mb-6">
                <input className="input w-full sm:w-52" type="text" aria-label="Search products" placeholder="Search products..." value={search} onChange={(e) => setSearch(e.target.value)}></input>
                <select className="input w-full sm:w-auto" aria-label="Product" value={chosen?.listingId ?? 0} onChange={(e) => setFormData({ ...formData, listing_id: Number(e.target.value) })}>
                    <option value={0}>-- product --</option>
                    {
                        products.map((p) => (
                            <option key={p.listingId} value={p.listingId}>{p.productName} (#{p.listingId})</option>
                        ))
                    }
                </select>
                <span>max</span>
                <input className="input w-24" type="number" min="1" aria-label="Largest quantity" value={formData.max_quantity || ""} onChange={(e) => setFormData({ ...formData, max_quantity: Number(e.target.value) })}></input>
                <span>per</span>
                <select className="input" aria-label="Period" value={formData.period_type} onChange={(e) => setFormData({ ...formData, period_type: e.target.value })}>
                    <option value="daily">day</option>
                    <option value="weekly">week</option>
                    <option value="monthly">month</option>
                </select>
                <button className="btn btn-primary" disabled={sending} onClick={setLimit}>{(sending) ? "Saving..." : "Save limit"}</button>
            </div>

            {
                (limits.length == 0) ? (<ListState loading={list.loading} error={list.error} count={0} emptyText="No limits set." onRetry={list.reload} />) : (
                    <div className="table-box">
                        <table className="table">
                            <thead><tr><th>Product</th><th>Limit</th><th>Set on</th><th></th></tr></thead>
                            <tbody>
                                {
                                    limits.map((l) => (
                                        <tr key={l.purchase_limit_id}>
                                            <td>{l.product_name} <span className="text-muted">(#{l.listing_id})</span></td>
                                            <td>{l.max_quantity} per {periodNames[l.period_type] ?? l.period_type}</td>
                                            <td>{new Date(l.created_at).toLocaleDateString()}</td>
                                            <td className="text-right"><button className="link-danger" onClick={() => { clearError(); setRemoving(l) }}>Remove</button></td>
                                        </tr>
                                    ))
                                }
                            </tbody>
                        </table>
                    </div>
                )
            }
        </div>
    )
}
