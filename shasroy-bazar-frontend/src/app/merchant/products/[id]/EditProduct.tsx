"use client"
import { useEffect, useState } from "react"
import ExpiryPhoto from "@/components/ExpiryPhoto"
import axios from "axios"
import Link from "next/link"
import { useParams } from "next/navigation"
import { API_URL, authHeader, getErrorMessage } from "@/lib/api"
import { Product } from "@/lib/types"
import { salePrice } from "@/lib/prices"
import StatusBadge from "@/components/StatusBadge"
import Message from "@/components/Message"

export type EditForm = {
    description: string,
    productPhotoUrl: string,
    expiryDate: string,
    expiryPhotoUrl: string,
}

export type StockForm = {
    quantity: string,
    reason: string,
    note: string,
}

export type Adjustment = {
    id: number,
    listingId: number,
    quantityChange: string,
    reason: string,
    note: string | null,
    createdAt: string,
}


export default function EditProduct() {

    const params = useParams<{ id: string }>()
    const listingId = params.id

    let [product, setProduct] = useState<Product | null>(null)
    let [history, setHistory] = useState<Adjustment[]>([])
    let [reload, setReload] = useState<number>(0)

    let [editForm, setEditForm] = useState<EditForm>({ description: "", productPhotoUrl: "", expiryDate: "", expiryPhotoUrl: "" })
    let [stockForm, setStockForm] = useState<StockForm>({ quantity: "", reason: "RESTOCK", note: "" })
    let [stockError, setStockError] = useState<string>("")

    let [success, setSuccess] = useState<string>("")
    let [error, setError] = useState<string>("")
    const [uploading, setUploading] = useState(false)
    let [sending, setSending] = useState<boolean>(false)

    useEffect(() => {
        async function loadData() {
            try {
                const res = await axios.get<Product>(API_URL + "/products/" + listingId, authHeader())
                setProduct(res.data)
                setEditForm({
                    description: res.data.description ?? "",
                    productPhotoUrl: res.data.productPhotoUrl ?? "",
                    expiryDate: res.data.expiryDate,
                    expiryPhotoUrl: res.data.expiryPhotoUrl,
                })

                const hist = await axios.get<Adjustment[]>(API_URL + "/inventory/" + listingId + "/history", authHeader())
                setHistory(hist.data)
            }
            catch (err) {
                setError(getErrorMessage(err))
            }
        }

        loadData()
    }, [listingId, reload])

    async function saveChanges() {
        setSuccess("")
        setError("")

        if (!editForm.expiryPhotoUrl.startsWith("http")) {
            setError("Upload a photo of the printed expiry date")
            return
        }

        // an empty product photo link takes the photo away
        const body: Record<string, string | null> = {
            description: editForm.description.trim(),
            expiryDate: editForm.expiryDate,
            expiryPhotoUrl: editForm.expiryPhotoUrl.trim(),
            productPhotoUrl: editForm.productPhotoUrl.trim() || null,
        }
        setSending(true)

        try {
            await axios.patch(API_URL + "/products/" + listingId, body, authHeader())
            setSuccess("Changes saved. The listing goes back to the administrator for review before customers see it again.")
            setReload(reload + 1)
        }
        catch (err) {
            setError(getErrorMessage(err))
        }
        finally {
            setSending(false)
        }
    }

    async function adjustStock() {
        setSuccess("")
        setError("")

        if (Number(stockForm.quantity) == 0) {
            setStockError("Enter a positive number to add stock or a negative number to remove it")
            return
        }
        if (product && Number(product.quantityAvailable) + Number(stockForm.quantity) < 0) {
            setStockError("You cannot remove more than the current stock")
            return
        }
        setStockError("")

        const body: Record<string, string | number> = { quantity: Number(stockForm.quantity), reason: stockForm.reason }
        if (stockForm.note.trim()) body.note = stockForm.note.trim()
        setSending(true)

        try {
            const res = await axios.post<{ quantityAvailable: number }>(API_URL + "/inventory/" + listingId + "/adjust", body, authHeader())
            setSuccess("Stock updated. New quantity: " + res.data.quantityAvailable)
            setStockForm({ quantity: "", reason: "RESTOCK", note: "" })
            setReload(reload + 1)
        }
        catch (err) {
            setError(getErrorMessage(err))
        }
        finally {
            setSending(false)
        }
    }


    return (
        <div>
            <Link href="/merchant/products" className="link">← Back to my products</Link>

            <Message success={success} error={error} />

            {
                (product == null) ? ((error) ? (<></>) : (<p className="mt-4">Loading...</p>)) : (
                    <>
                        <div className="flex flex-wrap items-center gap-3 mt-3 mb-6">
                            <h2 className="text-3xl font-bold">{product.productName}</h2>
                            <StatusBadge status={product.moderationStatus} />
                            <StatusBadge status={product.listingStatus} />
                            <span className="text-muted">{product.category} · {salePrice(product)} per {product.unit}</span>
                        </div>

                        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
                            <div className="card p-6 min-w-0">
                                <h2 className="text-xl font-bold mb-3">Edit listing</h2>
                                <p className="text-sm text-muted mb-3">Name, category, unit and price cannot be changed after listing.</p>

                                <label className="label">Description</label>
                                <textarea className="input w-full" rows={3} value={editForm.description} onChange={(e) => setEditForm({ ...editForm, description: e.target.value })}></textarea>

                                <label className="label mt-3">Expiry date</label>
                                <input className="input w-full" type="date" value={editForm.expiryDate} onChange={(e) => setEditForm({ ...editForm, expiryDate: e.target.value })}></input>

                                <ExpiryPhoto value={editForm.expiryPhotoUrl} disabled={sending || uploading} busy={setUploading}
                                    onPhoto={url => setEditForm(old => ({ ...old, expiryPhotoUrl: url }))} />

                                <label className="label mt-3">Product photo link</label>
                                <input className="input w-full" type="text" value={editForm.productPhotoUrl} onChange={(e) => setEditForm({ ...editForm, productPhotoUrl: e.target.value })}></input>

                                <button className="btn btn-primary mt-4" disabled={sending || uploading} onClick={saveChanges}>Save changes</button>
                            </div>

                            <div className="card p-6 min-w-0">
                                <h2 className="text-xl font-bold mb-1">Stock</h2>
                                <p className="text-3xl font-bold mb-3">{Number(product.quantityAvailable)} <span className="text-base font-normal text-muted">{product.unit} available</span></p>

                                <div className="grid grid-cols-2 gap-2">
                                    <input className="input w-full min-w-0" type="number" step="0.01" placeholder="+10 or -2" value={stockForm.quantity} onChange={(e) => setStockForm({ ...stockForm, quantity: e.target.value })}></input>
                                    <select className="input w-full min-w-0" value={stockForm.reason} onChange={(e) => setStockForm({ ...stockForm, reason: e.target.value })}>
                                        <option value="RESTOCK">Restock</option>
                                        <option value="DAMAGED">Damaged</option>
                                        <option value="SOLD_OFFLINE">Sold in shop</option>
                                        <option value="CORRECTION">Count correction</option>
                                    </select>
                                </div>
                                <input className="input w-full mt-2" type="text" placeholder="Note (optional)" value={stockForm.note} onChange={(e) => setStockForm({ ...stockForm, note: e.target.value })}></input>
                                {(stockError) ? (<p className="error-text">{stockError}</p>) : (<></>)}

                                <button className="btn btn-primary mt-3" disabled={sending || uploading} onClick={adjustStock}>Update stock</button>

                                <h3 className="font-bold mt-6 mb-2">Stock history</h3>
                                {
                                    (history.length == 0) ? (<p className="text-sm text-muted">No adjustments yet.</p>) : (
                                        <div className="overflow-x-auto">
                                <table className="table">
                                            <tbody>
                                                {
                                                    history.map((h) => (
                                                        <tr key={h.id}>
                                                            <td className={(Number(h.quantityChange) > 0) ? "text-primary font-semibold" : "text-danger font-semibold"}>
                                                                {(Number(h.quantityChange) > 0) ? "+" : ""}{Number(h.quantityChange)}
                                                            </td>
                                                            <td>{h.reason}</td>
                                                            <td className="text-muted">{h.note}</td>
                                                            <td className="text-muted text-right">{new Date(h.createdAt).toLocaleString()}</td>
                                                        </tr>
                                                    ))
                                                }
                                            </tbody>
                                        </table>
                                </div>
                                    )
                                }
                            </div>
                        </div>
                    </>
                )
            }
        </div>
    )
}
