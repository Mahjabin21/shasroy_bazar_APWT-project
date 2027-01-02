"use client"
import Pagination from "@/components/Pagination"
import ListingDetail from "@/components/ListingDetail"
import usePages from "@/hooks/usePages"
import useFetch from "@/hooks/useFetch"

import { useState } from "react"
import axios from "axios"
import { API_URL, authHeader, getErrorMessage } from "@/lib/api"
import { Product } from "@/lib/types"
import StatCard from "@/components/StatCard"
import Message from "@/components/Message"
import ProductImage from "@/components/ProductImage"

export type StockForm = {
    quantity: string,
    reason: string,
    note: string,
}

export type Adjustment = {
    id: number,
    quantityChange: string,
    reason: string,
    note: string | null,
    createdAt: string,
}

// a product with fewer units than this is shown as low stock
const LOW_STOCK = 10


export default function InventoryPage() {

    const [choice, setSelectedId] = useState<number>(0)
    const list = useFetch<Product[]>("/products/my")
    const products = (list.data ?? []).filter(p => p.listingStatus !== "REMOVED")
    const selectedId = choice || products[0]?.listingId || 0
    const changes = useFetch<Adjustment[]>(selectedId ? "/inventory/" + selectedId + "/history" : null)
    const history = changes.data ?? []

    let [adding, setAdding] = useState<boolean>(true)
    let [stockForm, setStockForm] = useState<StockForm>({ quantity: "", reason: "RESTOCK", note: "" })
    let [stockError, setStockError] = useState<string>("")

    let [success, setSuccess] = useState<string>("")
    let [error, setError] = useState<string>("")
    let [sending, setSending] = useState<boolean>(false)

    const selected = products.find((p) => p.listingId == selectedId)
    const stock = Number(selected?.quantityAvailable ?? 0)
    // rounded, because 0.1 + 0.2 is 0.30000000000000004 in JavaScript
    const quantity = Number(stockForm.quantity)
    const newStock = Math.round(((adding) ? stock + quantity : stock - quantity) * 100) / 100

    async function saveStock() {
        setSuccess("")
        setError("")

        if (quantity <= 0) {
            setStockError("Quantity must be more than 0")
            return
        }
        if (newStock < 0) {
            setStockError("You cannot remove more than the current stock")
            return
        }
        setStockError("")

        const body: Record<string, string | number> = {
            quantity: (adding) ? quantity : -quantity,
            reason: stockForm.reason,
        }
        if (stockForm.note.trim()) body.note = stockForm.note.trim()
        setSending(true)

        try {
            const res = await axios.post<{ quantityAvailable: number }>(API_URL + "/inventory/" + selectedId + "/adjust", body, authHeader())
            setSuccess("Stock updated. New quantity: " + res.data.quantityAvailable)
            setStockForm({ quantity: "", reason: (adding) ? "RESTOCK" : "DAMAGED", note: "" })
            list.reload()
            changes.reload()
        }
        catch (err) {
            setError(getErrorMessage(err))
        }
        finally {
            setSending(false)
        }
    }

    const most = Math.max(...products.map((p) => Number(p.quantityAvailable)), 1)
    const out = products.filter((p) => Number(p.quantityAvailable) == 0).length
    const low = products.filter((p) => Number(p.quantityAvailable) > 0 && Number(p.quantityAvailable) < LOW_STOCK).length


    const pager = usePages(products, 10)

    const [detailId, setDetailId] = useState<number | null>(null)

    return (
        <div>
            {detailId !== null && <ListingDetail id={detailId} close={() => setDetailId(null)} />}
            <div className="overflow-x-auto mb-3"><Pagination page={pager.page} totalPages={pager.totalPages} onChange={pager.setPage} /></div>
            {(list.loading || changes.loading) && <p role="status">Loading stock...</p>}
            <Message success={success} error={error || list.error || changes.error} />

            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-5 mb-6">
                <StatCard label="Total products" value={products.length} />
                <StatCard label="In stock" value={products.length - out} color="mint" />
                <StatCard label={"Low stock (below " + LOW_STOCK + ")"} value={low} color="gold" />
                <StatCard label="Out of stock" value={out} />
            </div>

            <div className="grid grid-cols-1 xl:grid-cols-[1fr_380px] gap-6 items-start">
                <div className="table-box">
                    <h2 className="text-xl font-bold px-6 py-5">Stock levels</h2>
                    <table className="table">
                        <thead>
                            <tr><th>Product</th><th>ID</th><th>In stock</th><th>Level</th><th>Unit</th><th>Action</th></tr>
                        </thead>
                        <tbody>
                            {
                                pager.shown.map((p) => (
                                    <tr key={p.listingId} className={(p.listingId == selectedId) ? "row-active" : ""}>
                                        <td><span className="flex items-center gap-2.5 font-semibold"><ProductImage name={p.productName} category={p.category} url={p.productPhotoUrl} />{p.productName}</span></td>
                                        <td><button className="link" onClick={() => setDetailId(p.listingId)}>Stock #{p.listingId}</button></td>
                                        <td className={(Number(p.quantityAvailable) < LOW_STOCK) ? "font-semibold text-danger" : "font-semibold"}>{Number(p.quantityAvailable)}</td>
                                        <td>
                                            <div className="w-36 h-2 rounded-full bg-line">
                                                <div className={(Number(p.quantityAvailable) < LOW_STOCK) ? "h-2 rounded-full bg-danger" : "h-2 rounded-full bg-primary"}
                                                    style={{ width: Number(p.quantityAvailable) / most * 100 + "%" }}></div>
                                            </div>
                                        </td>
                                        <td className="text-muted">{p.unit}</td>
                                        <td><button className="btn btn-mint" onClick={() => { setSelectedId(p.listingId); setStockError("") }}>Update stock</button></td>
                                    </tr>
                                ))
                            }
                        </tbody>
                    </table>
                    {(!list.loading && !list.error && products.length == 0) ? (<p className="text-muted p-6">No products yet.</p>) : (<></>)}
                </div>

                {
                    (selected) ? (
                        <div className="flex flex-col gap-5">
                            <div className="card p-6">
                                <h2 className="text-xl font-bold mb-3">Update stock</h2>

                                <div className="flex items-center gap-3 bg-page rounded-xl p-3 mb-4">
                                    <ProductImage name={selected.productName} category={selected.category} url={selected.productPhotoUrl} />
                                    <div>
                                        <p className="font-semibold">{selected.productName}</p>
                                        <p className={(stock < LOW_STOCK) ? "text-sm font-semibold text-danger" : "text-sm text-muted"}>{stock} {selected.unit} left</p>
                                    </div>
                                </div>

                                <div className="flex gap-2 mb-4">
                                    <button className={(adding) ? "btn btn-mint" : "btn btn-white"} onClick={() => { setAdding(true); setStockForm({ ...stockForm, reason: "RESTOCK" }) }}>Add stock</button>
                                    <button className={(adding) ? "btn btn-white" : "btn btn-mint"} onClick={() => { setAdding(false); setStockForm({ ...stockForm, reason: "DAMAGED" }) }}>Remove</button>
                                </div>

                                <label className="label">Quantity</label>
                                <input className="input w-full" type="number" min="0" step="0.01" placeholder="0" value={stockForm.quantity} onChange={(e) => setStockForm({ ...stockForm, quantity: e.target.value })}></input>
                                <span className="error-text">{stockError}</span>

                                <label className="label mt-4">Reason</label>
                                <select className="input w-full" value={stockForm.reason} onChange={(e) => setStockForm({ ...stockForm, reason: e.target.value })}>
                                    {(adding) ? (<option value="RESTOCK">Restock</option>) : (<option value="DAMAGED">Damaged</option>)}
                                    {(adding) ? (<></>) : (<option value="SOLD_OFFLINE">Sold in shop</option>)}
                                    <option value="CORRECTION">Count correction</option>
                                </select>

                                <label className="label mt-4">Note</label>
                                <input className="input w-full" type="text" placeholder="e.g. New supplier delivery" value={stockForm.note} onChange={(e) => setStockForm({ ...stockForm, note: e.target.value })}></input>

                                <button className="btn btn-primary w-full mt-4" disabled={sending} onClick={saveStock}>Save · new stock {newStock}</button>
                            </div>

                            <div className="card p-6">
                                <h2 className="text-xl font-bold mb-2">Recent stock movement</h2>
                                {(!changes.loading && history.length == 0) ? (<p className="text-muted">No changes yet.</p>) : (<></>)}
                                {
                                    history.slice(0, 6).map((h) => (
                                        <div key={h.id} className="flex justify-between gap-3 border-b border-line last:border-0 py-3">
                                            <span>{h.note ?? h.reason.replaceAll("_", " ").toLowerCase()}</span>
                                            <span className={(Number(h.quantityChange) > 0) ? "font-semibold text-primary whitespace-nowrap" : "font-semibold text-danger whitespace-nowrap"}>
                                                {(Number(h.quantityChange) > 0) ? "+" : ""}{Number(h.quantityChange)} · {new Date(h.createdAt).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}
                                            </span>
                                        </div>
                                    ))
                                }
                            </div>
                        </div>
                    ) : (<></>)
                }
            </div>
        </div>
    )
}
