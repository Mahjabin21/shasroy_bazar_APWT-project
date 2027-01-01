"use client"

import { useEffect, useState } from "react"
import axios from "axios"
import { API_URL, authHeader, getErrorMessage } from "@/lib/api"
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

    let [bundles, setBundles] = useState<Bundle[]>([])
    let [products, setProducts] = useState<Product[]>([])
    let [reload, setReload] = useState<number>(0)

    let [tab, setTab] = useState<string>("All")
    let [newName, setNewName] = useState<string>("")
    // one "add item" form per bundle, stored by bundle id
    let [itemForms, setItemForms] = useState<Record<number, ItemForm>>({})

    let [success, setSuccess] = useState<string>("")
    let [error, setError] = useState<string>("")
    let [sending, setSending] = useState<boolean>(false)

    useEffect(() => {
        async function loadData() {
            try {
                const res = await axios.get<Bundle[]>(API_URL + "/bundles", authHeader())
                setBundles(res.data)

                const prod = await axios.get<Product[]>(API_URL + "/products/my", authHeader())
                // only these can be added to a bundle
                setProducts(prod.data.filter((p) => p.listingStatus == "ACTIVE" && p.systemPrice != null))
            }
            catch (err) {
                setError(getErrorMessage(err))
            }
        }

        loadData()
    }, [reload])

    // runs a request, shows the result and reloads the list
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


    return (
        <div>
            <Message success={success} error={error} />

            <div className="grid grid-cols-1 xl:grid-cols-[1fr_380px] gap-6 items-start">
                <div>
                    <div className="flex flex-wrap items-center gap-3 mb-5">
                        <h2 className="text-2xl font-bold mr-auto">Your bundles <span className="text-base font-normal text-muted">({bundles.length})</span></h2>
                        <Tabs options={["All", "Active", "Paused"]} value={tab} onChange={setTab} />
                    </div>

                    {(shown.length == 0) ? (<p className="text-muted">No bundles here.</p>) : (<></>)}

                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                        {
                            shown.map((b) => (
                                <div key={b.bundleId} className="card p-5 flex flex-col">
                                    <div className="flex justify-center gap-2 bg-cream rounded-xl p-6 mb-4">
                                        {
                                            ((b.items ?? []).length == 0) ? (<span className="text-muted">Empty bundle</span>) : (
                                                (b.items ?? []).slice(0, 4).map((item) => (
                                                    <ProductImage key={item.listingId} name={item.product.productName} category={item.product.category} url={item.product.productPhotoUrl} className="size-14 bg-surface" />
                                                ))
                                            )
                                        }
                                    </div>

                                    <div className="flex items-center justify-between mb-2">
                                        <h3 className="card-title">{b.bundleName}</h3>
                                        <StatusBadge status={(b.bundleStatus == "ACTIVE") ? "Active" : "Paused"} />
                                    </div>

                                    {
                                        (b.items ?? []).map((item) => (
                                            <div key={item.listingId} className="flex items-center gap-2 text-muted py-1">
                                                <span>{item.product.productName} × {Number(item.quantity)} {item.product.unit}</span>
                                                <button className="link-danger ml-auto text-[13px]" disabled={sending} onClick={() => run(
                                                    () => axios.delete(API_URL + "/bundles/" + b.bundleId + "/items/" + item.listingId, authHeader()),
                                                    "Item removed."
                                                )}>Remove</button>
                                            </div>
                                        ))
                                    }

                                    <div className="flex gap-2 my-3">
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

                                        <button className="link-danger" disabled={sending} onClick={() => {
                                            if (window.confirm("Delete " + b.bundleName + "?")) {
                                                run(() => axios.delete(API_URL + "/bundles/" + b.bundleId, authHeader()), "Bundle deleted.")
                                            }
                                        }}>Delete</button>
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
