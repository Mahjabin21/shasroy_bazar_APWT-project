"use client"
import { itemPath, wholeQuantity } from "@/lib/productActions"
import Pagination from "@/components/Pagination"
import ConfirmModal from "@/components/ConfirmModal"
import SubmitButton from "@/components/SubmitButton"
import Modal from "@/components/Modal"
import usePages from "@/hooks/usePages"
import useSend from "@/hooks/useSend"
import useFetch from "@/hooks/useFetch"
import { useToast } from "@/components/Toast"

import { useState } from "react"
import axios from "axios"
import { API_URL, authHeader } from "@/lib/api"
import { Bundle, Product } from "@/lib/types"
import StatusBadge from "@/components/StatusBadge"
import Message from "@/components/Message"
import ProductImage from "@/components/ProductImage"
import Tabs from "@/components/Tabs"

export type ItemForm = {
    listingId: number,
    quantity: string,
}


export default function MerchantBundlesPage() {

    const list = useFetch<Bundle[]>("/bundles")
    const catalog = useFetch<Product[]>("/products/my")
    const bundles = list.data ?? []
    const products = (catalog.data ?? []).filter(p => p.listingStatus === "ACTIVE" && p.systemPrice != null)
    const [confirm, setConfirm] = useState<Bundle | null>(null)
    const [edit, setEdit] = useState<{ path: string, name: string, value: string } | null>(null)
    const refresh = () => { list.reload(); catalog.reload() }

    let [tab, setTab] = useState<string>("All")
    let [newName, setNewName] = useState<string>("")
    // one "add item" form per bundle, stored by bundle id
    let [itemForms, setItemForms] = useState<Record<number, ItemForm>>({})

    let [success, setSuccess] = useState<string>("")
    let [error, setError] = useState<string>("")
    const {send, sending, error: sendError, clearError} = useSend()
    const toast = useToast()
    async function run(action: () => Promise<unknown>, message: string) {
        setSuccess("")
        setError("")
        if (await send(action)) {
            toast(message)
            refresh()
            setConfirm(null)
            return true
        }
        return false
    }

    function createBundle() {
        if (newName.trim().length == 0) {
            setError("Enter a bundle name")
            return
        }
        run(() => axios.post(API_URL + "/bundles", { bundleName: newName.trim() }, authHeader()), "Bundle created. Now add products to it.")
        setNewName("")
    }

    function addItem(bundleId: number) {
        const form = itemForms[bundleId] ?? { listingId: 0, quantity: "1" }

        const quantity = Number(form.quantity)

        if (form.listingId == 0 || !Number.isInteger(quantity) || quantity < 1) {
            setSuccess("")
            setError("Choose a product and a whole quantity of at least 1")
            return
        }
        run(() => axios.post(API_URL + "/bundles/" + bundleId + "/items", { listingId: form.listingId, quantity: quantity }, authHeader()), "Product added. The bundle price was recalculated.")
    }

    function setItemForm(bundleId: number, form: ItemForm) {
        setItemForms({ ...itemForms, [bundleId]: form })
    }

    const shown = bundles.filter((b) => tab == "All" || (tab == "Active") == (b.bundleStatus == "ACTIVE"))


    const pager = usePages(shown, 10)

    return (
        <div>
            <div className="overflow-x-auto mb-3"><Pagination page={pager.page} totalPages={pager.totalPages} onChange={pager.setPage} /></div>
            <Message error={list.error || catalog.error} />
            {confirm && <ConfirmModal title={"Delete " + confirm.bundleName + "?"} confirmText="Delete" sending={sending}
                onClose={() => setConfirm(null)} error={sendError}
                onConfirm={() => run(() => axios.delete(API_URL + "/bundles/" + confirm.bundleId, authHeader()), "Bundle deleted.")} />}
            {edit && <Modal title={"Change quantity · " + edit.name} onClose={() => setEdit(null)}>
                <form onSubmit={async e => {
                    e.preventDefault()
                    const quantity = wholeQuantity(edit.value)
                    if (quantity === null) return
                    if (await run(() => axios.patch(API_URL + edit.path, { quantity }, authHeader()), "Bundle quantity updated.")) setEdit(null)
                }}>
                    <label className="label" htmlFor="item-count">Whole units per bundle</label>
                    <input id="item-count" className="input w-full mb-4" required type="number" min="1" max="99999999" step="1"
                        value={edit.value} onChange={e => setEdit({ ...edit, value: e.target.value })} />
                    <Message error={sendError} />
                    <SubmitButton sending={sending} text="Save quantity" />
                </form>
            </Modal>}
            <Message success={success} error={error || sendError} />

            <div className="grid grid-cols-1 xl:grid-cols-[1fr_380px] gap-6 items-start">
                {/* as high as the screen while loading, so the form below does not jump */}
                <div className={(list.loading && !list.data) ? "min-h-screen" : ""}>
                    <div className="flex flex-wrap items-center gap-3 mb-5">
                        <h2 className="text-2xl font-bold mr-auto">Your bundles <span className="text-base font-normal text-muted">({bundles.length})</span></h2>
                        <Tabs options={["All", "Active", "Paused"]} value={tab} onChange={setTab} />
                    </div>

                    {(list.loading || catalog.loading) && <p role="status">Loading bundles...</p>}
                    {(!list.loading && !list.error && shown.length == 0) ? (<p className="text-muted">No bundles here.</p>) : (<></>)}

                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                        {
                            pager.shown.map((b) => (
                                <div key={b.bundleId} className="card p-5 flex flex-col">
                                    <div className="flex flex-wrap justify-center gap-2 bg-cream rounded-xl p-6 mb-4">
                                        {
                                            ((b.items ?? []).length == 0) ? (<span className="text-muted">Empty bundle</span>) : (
                                                (b.items ?? []).slice(0, 4).map((item) => (
                                                    <ProductImage key={item.listingId} name={item.product.productName} category={item.product.category} url={item.product.productPhotoUrl} sizes="56px" className="size-14 bg-surface" />
                                                ))
                                            )
                                        }
                                    </div>

                                    <div className="flex flex-wrap items-center justify-between break-all mb-2">
                                        <h3 className="card-title">{b.bundleName}</h3>
                                        <StatusBadge status={(b.bundleStatus == "ACTIVE") ? "Active" : "Paused"} />
                                    </div>

                                    {
                                        (b.items ?? []).map((item) => (
                                            <div key={item.listingId} className="flex flex-wrap items-center gap-2 text-muted py-1">
                                                <span>{item.product.productName} × {Number(item.quantity)} {item.product.unit}</span>
                                                <button className="link" disabled={sending} onClick={() => { clearError(); setEdit({
                                                    path: itemPath(b.bundleId, item.listingId),
                                                    name: item.product.productName, value: String(Number(item.quantity))
                                                }) }}>Change quantity</button>
                                                <button className="link-danger ml-auto text-sm" disabled={sending} onClick={() => run(
                                                    () => axios.delete(API_URL + "/bundles/" + b.bundleId + "/items/" + item.listingId, authHeader()),
                                                    "Item removed."
                                                )}>Remove</button>
                                            </div>
                                        ))
                                    }

                                    <div className="flex flex-wrap gap-2 my-3">
                                        <select className="input flex-1 min-w-0" value={itemForms[b.bundleId]?.listingId ?? 0} onChange={(e) => {
                                            setItemForm(b.bundleId, { listingId: Number(e.target.value), quantity: itemForms[b.bundleId]?.quantity ?? "1" })
                                        }}>
                                            <option value={0}>Add a product...</option>
                                            {
                                                products.map((p) => (
                                                    <option key={p.listingId} value={p.listingId}>{p.productName} (Tk {p.systemPrice}/{p.unit})</option>
                                                ))
                                            }
                                        </select>
                                        <input className="input w-18" type="number" min="1" step="1" aria-label="Quantity" value={itemForms[b.bundleId]?.quantity ?? "1"} onChange={(e) => {
                                            setItemForm(b.bundleId, { listingId: itemForms[b.bundleId]?.listingId ?? 0, quantity: e.target.value })
                                        }}></input>
                                        <button className="btn btn-mint" disabled={sending} onClick={() => addItem(b.bundleId)}>Add</button>
                                    </div>

                                    <p className="text-2xl font-bold mt-auto pb-3">Tk {b.bundlePrice}</p>

                                    <div className="flex justify-between border-t border-line pt-3">
                                        <button className="link" disabled={sending} onClick={() => run(
                                            () => axios.patch(API_URL + "/bundles/" + b.bundleId, { bundleStatus: (b.bundleStatus == "ACTIVE") ? "INACTIVE" : "ACTIVE" }, authHeader()),
                                            "Bundle status changed."
                                        )}>{(b.bundleStatus == "ACTIVE") ? "Pause bundle" : "Activate bundle"}</button>

                                        <button className="link-danger" disabled={sending} onClick={() => { clearError(); setConfirm(b) }}>Delete</button>
                                    </div>
                                </div>
                            ))
                        }
                    </div>
                </div>

                <div className="card p-6">
                    <h2 className="text-xl font-bold mb-4">Create bundle</h2>
                    <label className="label">Bundle name</label>
                    <input className="input w-full" type="text" placeholder="New bundle name, e.g. Breakfast Pack" value={newName} onChange={(e) => setNewName(e.target.value)}></input>
                    <p className="rounded-xl bg-gold-tint border border-gold-line text-gold-text font-medium p-4 my-4">Create the bundle first, then add products to its card. The price is added up for you.</p>
                    <button className="btn btn-primary w-full" disabled={sending} onClick={createBundle}>Create bundle</button>
                </div>
            </div>
        </div>
    )
}
