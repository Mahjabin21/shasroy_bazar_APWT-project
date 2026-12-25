"use client"
import { useEffect, useState } from "react"
import axios from "axios"
import { API_URL, authHeader, getErrorMessage } from "@/lib/api"
import { Product, ProductSearchResult } from "@/lib/types"
import Message from "@/components/Message"

export type PurchaseLimit = {
    purchase_limit_id: number,
    listing_id: number,
    max_quantity: number,
    period_type: string,
    created_at: string,
}

export type FormData = {
    listing_id: number,
    max_quantity: number,
    period_type: string,
}


export default function PurchaseLimitsPage() {

    let [limits, setLimits] = useState<PurchaseLimit[]>([])
    let [products, setProducts] = useState<Product[]>([])
    let [reload, setReload] = useState<number>(0)
    let [formData, setFormData] = useState<FormData>({ listing_id: 0, max_quantity: 5, period_type: "daily" })
    let [success, setSuccess] = useState<string>("")
    let [error, setError] = useState<string>("")

    useEffect(() => {
        async function loadData() {
            try {
                const l = await axios.get<PurchaseLimit[]>(API_URL + "/purchase-limits", authHeader())
                setLimits(l.data)

                const p = await axios.get<ProductSearchResult>(API_URL + "/products", { ...authHeader(), params: { limit: 100 } })
                setProducts(p.data.items)
            }
            catch (err) {
                setError(getErrorMessage(err))
            }
        }

        loadData()
    }, [reload])

    function productName(listingId: number): string {
        const p = products.find((x) => x.listingId == listingId)
        return (p) ? p.productName : "Listing #" + listingId
    }

    async function setLimit() {
        setSuccess("")
        setError("")

        if (formData.listing_id == 0 || !Number.isInteger(formData.max_quantity) || formData.max_quantity < 1) {
            setError("Choose a product and a whole-number limit of at least 1.")
            return
        }

        try {
            await axios.post(API_URL + "/purchase-limits/set-limit", formData, authHeader())
            setSuccess("Limit saved for " + productName(formData.listing_id) + ".")
            setReload(reload + 1)
        }
        catch (err) {
            setError(getErrorMessage(err))
        }
    }

    async function deleteLimit(id: number) {
        setSuccess("")
        setError("")

        try {
            await axios.delete(API_URL + "/purchase-limits/" + id, authHeader())
            setSuccess("Limit removed.")
            setReload(reload + 1)
        }
        catch (err) {
            setError(getErrorMessage(err))
        }
    }


    return (
        <div>
            <p className="text-muted mb-6">Limit how much one customer can buy of a product in a period, so stock is shared fairly.</p>

            <Message success={success} error={error} />

            <div className="flex flex-wrap gap-2 items-center card p-4 mb-6">
                <select className="input" value={formData.listing_id} onChange={(e) => setFormData({ ...formData, listing_id: Number(e.target.value) })}>
                    <option value={0}>-- product --</option>
                    {
                        products.map((p) => (
                            <option key={p.listingId} value={p.listingId}>{p.productName} (#{p.listingId})</option>
                        ))
                    }
                </select>
                <span>max</span>
                <input className="input w-24" type="number" min="1" value={formData.max_quantity} onChange={(e) => setFormData({ ...formData, max_quantity: Number(e.target.value) })}></input>
                <span>per</span>
                <select className="input" value={formData.period_type} onChange={(e) => setFormData({ ...formData, period_type: e.target.value })}>
                    <option value="daily">day</option>
                    <option value="weekly">week</option>
                    <option value="monthly">month</option>
                </select>
                <button className="btn btn-primary" onClick={setLimit}>Save limit</button>
            </div>

            {
                (limits.length == 0) ? (<p className="text-muted">No limits set.</p>) : (
                    <div className="table-box">
                        <table className="table">
                            <thead><tr><th>Product</th><th>Limit</th><th>Set on</th><th></th></tr></thead>
                            <tbody>
                                {
                                    limits.map((l) => (
                                        <tr key={l.purchase_limit_id}>
                                            <td>{productName(l.listing_id)}</td>
                                            <td>{l.max_quantity} per {l.period_type}</td>
                                            <td>{new Date(l.created_at).toLocaleDateString()}</td>
                                            <td className="text-right"><button className="link-danger" onClick={() => deleteLimit(l.purchase_limit_id)}>Remove</button></td>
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
