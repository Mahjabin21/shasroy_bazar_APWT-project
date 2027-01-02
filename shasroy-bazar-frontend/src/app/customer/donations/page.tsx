"use client"

import { useState } from "react"
import axios from "axios"
import Link from "next/link"
import { API_URL, authHeader } from "@/lib/api"
import { Donation, Product, ProductSearchResult } from "@/lib/types"
import StatusBadge from "@/components/StatusBadge"
import Message from "@/components/Message"
import ListState from "@/components/ListState"
import SubmitButton from "@/components/SubmitButton"
import { useToast } from "@/components/Toast"
import useFetch from "@/hooks/useFetch"
import useSend from "@/hooks/useSend"

export type FormData = {
    listing_id: number,
    quantity: string,   // as typed: empty shows the example text
}

export type ErrorData =
    {
        listing_id?: string,
        quantity?: string,
    }


export default function CustomerDonationsPage() {

    const showToast = useToast()
    const { sending, error, send, clearError } = useSend()

    const zone = useFetch<{ selectedZone: { zoneId: number } | null }>("/users/selected-zone")
    const zoneId = zone.data?.selectedZone?.zoneId ?? 0

    const productList = useFetch<ProductSearchResult>("/products", { limit: "100" })
    const products: Product[] = productList.data?.items ?? []

    const list = useFetch<Donation[]>("/donations/my-donations")
    const donations = list.data ?? []

    let [formData, setFormData] = useState<FormData>({ listing_id: 0, quantity: "" })
    let [errorData, setErrorData] = useState<ErrorData>({})

    const Validate = () => {

        const errorObj: ErrorData = {}

        if (formData.listing_id == 0) {
            errorObj.listing_id = "Choose a product"
        }

        const quantity = Number(formData.quantity)

        if (!Number.isInteger(quantity) || quantity < 1) {
            errorObj.quantity = "Quantity must be a whole number of at least 1"
        }
        else {
            const product = products.find((p) => p.listingId == formData.listing_id)

            if (product && quantity > Number(product.quantityAvailable)) {
                errorObj.quantity = "Only " + Number(product.quantityAvailable) + " available"
            }
        }

        setErrorData(errorObj)

        return Object.keys(errorObj).length === 0;
    }

    const sendData = async () => {
        clearError()

        // useSend stops a second click, which would create a second donation
        if (!Validate()) {
            return
        }

        const ok = await send(() => axios.post(API_URL + "/donations/user-donate", {
            listing_id: formData.listing_id,
            zone_id: zoneId,
            quantity: Number(formData.quantity),
        }, authHeader()))

        if (ok) {
            showToast("Donation request submitted. An administrator will allocate it to an organisation.")
            setFormData({ listing_id: 0, quantity: "" })
            list.reload()
            productList.reload()
        }
    }


    return (
        <div>
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                <form className="card p-5 sm:p-6 h-fit" onSubmit={(e) => { e.preventDefault(); sendData() }}>
                    <h2 className="text-xl font-bold mb-3">Donate a product</h2>

                    {
                        (zone.data && zoneId == 0) ? (
                            <p className="bg-gold-tint border border-gold-line rounded-xl p-3 mb-3">
                                Choose your zone before you donate. <Link href="/customer/zone" className="underline">Choose a zone</Link>
                            </p>
                        ) : (<></>)
                    }

                    <Message error={error} />

                    <label className="label" htmlFor="listing_id">Product</label>
                    <select id="listing_id" className="input w-full" value={formData.listing_id} onChange={(e) => {
                        setFormData({ ...formData, listing_id: Number(e.target.value) })
                    }}>
                        <option value={0}>{(productList.loading && products.length == 0) ? "Loading..." : "-- choose --"}</option>
                        {
                            products.map((p) => (
                                <option key={p.listingId} value={p.listingId}>{p.productName} (৳{p.systemPrice}, {Number(p.quantityAvailable)} {p.unit} left)</option>
                            ))
                        }
                    </select>
                    <span className="error-text" role="alert">{errorData.listing_id}</span>
                    {
                        (zone.error || productList.error) ? (
                            <p className="error-text" role="alert">
                                {zone.error || productList.error} <button type="button" className="link" onClick={() => { zone.reload(); productList.reload() }}>Try again</button>
                            </p>
                        ) : (<></>)
                    }

                    <label className="label mt-3" htmlFor="quantity">Quantity</label>
                    <input id="quantity" className="input w-full" type="number" min="0" step="any" placeholder="e.g. 2" value={formData.quantity} onChange={(e) => {
                        setFormData({ ...formData, quantity: e.target.value })
                    }}></input>
                    <span className="error-text" role="alert">{errorData.quantity}</span>

                    <div className="mt-4"><SubmitButton text="Donate" sending={sending} sendingText="Sending..." /></div>
                </form>

                <div className="lg:col-span-2">
                    <h2 className="text-xl font-bold mb-3">My donations</h2>
                    <ListState loading={list.loading} error={list.error} count={donations.length} emptyText="No donations yet." onRetry={list.reload} />

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        {
                            donations.map((d) => (
                                <div key={d.donation_id} data-item={d.donation_id} className="card p-5">
                                    <div className="flex justify-between items-start gap-3">
                                        <p className="font-bold min-w-0 break-words">{d.listing.productName}</p>
                                        <StatusBadge status={d.donation_status} />
                                    </div>
                                    <p className="text-sm text-muted">Quantity: {Number(d.quantity)} {d.listing.unit}</p>
                                    {(d.allocatedOrg) ? (<p className="text-sm text-muted break-words">Allocated to: {d.allocatedOrg.org_name}</p>) : (<></>)}
                                    {(d.rejection_reason) ? (<p className="text-sm text-danger break-words">Rejected: {d.rejection_reason}</p>) : (<></>)}
                                </div>
                            ))
                        }
                    </div>
                </div>
            </div>
        </div>
    )
}
