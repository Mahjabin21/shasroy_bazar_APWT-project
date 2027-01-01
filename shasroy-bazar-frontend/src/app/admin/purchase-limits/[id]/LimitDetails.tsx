"use client"

import { useEffect, useState } from "react"
import axios from "axios"
import Link from "next/link"
import { useParams } from "next/navigation"
import { API_URL, authHeader, getErrorMessage, isNotFound } from "@/lib/api"
import { PurchaseLimit, periodNames } from "@/lib/purchaseLimit"
import { Product } from "@/lib/types"
import Message from "@/components/Message"
import ListState from "@/components/ListState"
import ConfirmModal from "@/components/ConfirmModal"
import SubmitButton from "@/components/SubmitButton"
import { useToast } from "@/components/Toast"
import useFetch from "@/hooks/useFetch"
import useSend from "@/hooks/useSend"

export type FormData = {
    max_quantity: string,
    period_type: string,
}

export type ErrorData = {
    max_quantity: string,
}


// The purchase limit of one product: see it, change it or remove it
export default function LimitDetails() {

    const params = useParams<{ id: string }>()
    const listingId = (/^\d+$/.test(params.id)) ? params.id : "0"

    const showToast = useToast()
    const { sending, error: sendError, send, clearError } = useSend()

    const { data: product, loading, error, reload } = useFetch<Product>("/products/" + listingId)

    let [limit, setLimit] = useState<PurchaseLimit | null>(null)
    let [loaded, setLoaded] = useState<boolean>(false)
    let [limitError, setLimitError] = useState<string>("")
    let [tries, setTries] = useState<number>(0)
    let [removing, setRemoving] = useState<boolean>(false)

    let [formData, setFormData] = useState<FormData>({ max_quantity: "", period_type: "daily" })
    let [errorData, setErrorData] = useState<ErrorData>({ max_quantity: "" })

    useEffect(() => {
        async function loadData() {
            setLoaded(false)
            setLimitError("")

            // not with useFetch, because here a 404 is an answer: this product has no limit
            try {
                const res = await axios.get<PurchaseLimit>(API_URL + "/purchase-limits/listing/" + listingId, authHeader())
                setLimit(res.data)
                setFormData({ max_quantity: String(res.data.max_quantity), period_type: res.data.period_type })
            }
            catch (err) {
                setLimit(null)
                setLimitError((isNotFound(err)) ? "" : getErrorMessage(err))
            }

            setLoaded(true)
        }

        loadData()
    }, [listingId, tries])

    function Validate(): boolean {
        let errors: ErrorData = { max_quantity: "" }

        if (!/^\d+$/.test(formData.max_quantity) || Number(formData.max_quantity) < 1) {
            errors.max_quantity = "Write a whole number of at least 1"
        }

        setErrorData(errors)
        return errors.max_quantity == ""
    }

    async function saveLimit() {
        clearError()

        if (!Validate()) {
            return
        }

        await send(async () => {
            const res = await axios.post<PurchaseLimit>(API_URL + "/purchase-limits/set-limit", {
                listing_id: Number(listingId),
                max_quantity: Number(formData.max_quantity),
                period_type: formData.period_type,
            }, authHeader())
            setLimit(res.data)
            showToast("Limit saved.")
        })
    }

    async function removeLimit(id: number) {
        const ok = await send(() => axios.delete(API_URL + "/purchase-limits/" + id, authHeader()))

        if (ok) {
            setRemoving(false)
            setLimit(null)
            setFormData({ max_quantity: "", period_type: "daily" })
            showToast("Limit removed.")
        }
    }

    const ready = (product != undefined && loaded && limitError == "")


    return (
        <div>
            <Link href="/admin/purchase-limits" className="link">← Back to purchase limits</Link>

            {
                (removing && limit) ? (
                    <ConfirmModal title={"Remove the limit of " + product?.productName + "?"} text="Customers can then buy as much of it as they want."
                        confirmText="Remove limit" sending={sending} error={sendError}
                        onConfirm={() => removeLimit(limit.purchase_limit_id)}
                        onClose={() => { setRemoving(false); clearError() }} />
                ) : (<></>)
            }

            {
                (!ready) ? (
                    <ListState loading={loading || !loaded} error={error || limitError} count={0} emptyText="This product was not found."
                        onRetry={() => { reload(); setTries(tries + 1) }} />
                ) : (
                    <div className="card max-w-2xl p-5 mt-4">
                        <h2 className="card-title break-words">{product.productName} <span className="text-muted">(#{product.listingId})</span></h2>
                        <p className="text-muted">{product.category} · {product.quantityAvailable} {product.unit} in stock</p>

                        <p className="rounded-[10px] bg-mint text-primary font-semibold p-4 my-4">
                            {(limit) ? "One customer can buy " + limit.max_quantity + " per " + (periodNames[limit.period_type] ?? limit.period_type) + "." : "No limit: customers can buy as much of it as they want."}
                        </p>

                        <Message error={(removing) ? "" : sendError} />

                        <form onSubmit={(e) => { e.preventDefault(); saveLimit() }}>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                <div>
                                    <label className="label" htmlFor="max_quantity">Largest quantity</label>
                                    <input className="input w-full" type="number" id="max_quantity" value={formData.max_quantity} onChange={(e) => setFormData({ ...formData, max_quantity: e.target.value })}></input>
                                    <span className="error-text" role="alert">{errorData.max_quantity}</span>
                                </div>
                                <div>
                                    <label className="label" htmlFor="period_type">Per</label>
                                    <select className="input w-full" id="period_type" value={formData.period_type} onChange={(e) => setFormData({ ...formData, period_type: e.target.value })}>
                                        <option value="daily">day</option>
                                        <option value="weekly">week</option>
                                        <option value="monthly">month</option>
                                    </select>
                                </div>
                            </div>

                            <div className="flex flex-wrap gap-3 mt-5">
                                <SubmitButton text={(limit) ? "Save changes" : "Set limit"} sending={sending} />
                                {(limit) ? (<button type="button" className="btn btn-danger" disabled={sending} onClick={() => { clearError(); setRemoving(true) }}>Remove limit</button>) : (<></>)}
                            </div>
                        </form>
                    </div>
                )
            }
        </div>
    )
}
