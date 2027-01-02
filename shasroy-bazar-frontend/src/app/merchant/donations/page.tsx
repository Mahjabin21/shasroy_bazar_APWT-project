"use client"

import { useState } from "react"
import axios from "axios"
import { API_URL, authHeader } from "@/lib/api"
import { Donation, Product } from "@/lib/types"
import StatusBadge from "@/components/StatusBadge"
import Message from "@/components/Message"
import StatCard from "@/components/StatCard"
import ListState from "@/components/ListState"
import SubmitButton from "@/components/SubmitButton"
import { useToast } from "@/components/Toast"
import useFetch from "@/hooks/useFetch"
import useSend from "@/hooks/useSend"

export type FormData = {
    listing_id: number,
    zone_id: number,
    quantity: string,   // as typed: empty shows the example text
}

export type ErrorData =
    {
        listing_id?: string,
        zone_id?: string,
        quantity?: string,
    }


export type MerchantZone = {
    zoneId: number,
    zoneName: string,
    zoneStatus: string,
}


export default function MerchantDonationsPage() {

    const showToast = useToast()
    const { sending, error, send, clearError } = useSend()

    // only approved, active listings can be donated
    const productList = useFetch<Product[]>("/products/my")
    const products = (productList.data ?? []).filter((p) => p.moderationStatus == "APPROVED" && p.listingStatus == "ACTIVE")

    const zoneList = useFetch<{ zones: MerchantZone[] }>("/merchants/zones")
    const zones = (zoneList.data?.zones ?? []).filter((z) => z.zoneStatus == "active")

    const list = useFetch<Donation[]>("/donations/merchant-donations")
    const donations = list.data ?? []

    let [formData, setFormData] = useState<FormData>({ listing_id: 0, zone_id: 0, quantity: "" })
    let [errorData, setErrorData] = useState<ErrorData>({})

    const Validate = () => {

        const errorObj: ErrorData = {}

        if (formData.listing_id == 0) {
            errorObj.listing_id = "Choose a product"
        }

        if (formData.zone_id == 0) {
            errorObj.zone_id = "Choose a service zone"
        }

        const quantity = Number(formData.quantity)

        if (!Number.isInteger(quantity) || quantity < 1) {
            errorObj.quantity = "Quantity must be a whole number of at least 1"
        }
        else {
            const product = products.find((p) => p.listingId == formData.listing_id)

            if (product && quantity > Number(product.quantityAvailable)) {
                errorObj.quantity = "Only " + Number(product.quantityAvailable) + " in stock"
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

        const ok = await send(() => axios.post(API_URL + "/donations/merchant-donate", { ...formData, quantity: Number(formData.quantity) }, authHeader()))

        if (ok) {
            showToast("Donation submitted. An administrator will allocate it to a verified organisation.")
            setFormData({ ...formData, listing_id: 0, quantity: "" })
            list.reload()
            productList.reload()
        }
    }

    const delivered = donations.filter((d) => d.donation_status == "delivered")
    const waiting = donations.filter((d) => d.donation_status == "pending" || d.donation_status == "allocated")
    const helped = new Set(donations.filter((d) => d.allocatedOrg).map((d) => d.allocatedOrg?.org_id))


    return (
        <div>
            {/* a number that is not loaded is shown as "...", because 0 would be wrong */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-5 mb-6">
                <StatCard label="Units donated" value={(list.data) ? delivered.reduce((sum, d) => sum + Number(d.quantity), 0) : "..."} color="mint" />
                <StatCard label="Organisations helped" value={(list.data) ? helped.size : "..."} />
                <StatCard label="Waiting" value={(list.data) ? waiting.length : "..."} color="gold" />
            </div>

            <div className="grid grid-cols-1 xl:grid-cols-[1fr_440px] gap-6 items-start">
                <div className="table-box">
                    <h2 className="text-xl font-bold px-6 py-5">Donation history</h2>
                    <table className="table">
                        <thead>
                            <tr><th>ID</th><th>Organisation</th><th>Items</th><th>Status</th></tr>
                        </thead>
                        <tbody>
                            {
                                donations.map((d) => (
                                    <tr key={d.donation_id} data-item={d.donation_id}>
                                        <td className="font-semibold">#{d.donation_id}</td>
                                        <td className="font-semibold">{d.allocatedOrg?.org_name ?? "Not allocated yet"}</td>
                                        <td className="text-muted">{d.listing.productName} × {Number(d.quantity)} {d.listing.unit}</td>
                                        <td>
                                            <StatusBadge status={d.donation_status} />
                                            {(d.rejection_reason) ? (<span className="block text-xs text-danger mt-1">{d.rejection_reason}</span>) : (<></>)}
                                        </td>
                                    </tr>
                                ))
                            }
                        </tbody>
                    </table>
                    <ListState loading={list.loading} error={list.error} count={donations.length} emptyText="No donations yet." onRetry={list.reload} />
                </div>

                <form className="card p-5 sm:p-6" onSubmit={(e) => { e.preventDefault(); sendData() }}>
                    <h2 className="text-xl font-bold mb-1">Donate food</h2>
                    <p className="text-muted mb-4">Pick near-expiry items that are still safe to eat. An administrator sends them to a verified organisation.</p>

                    <Message error={error} />

                    <label className="label" htmlFor="listing_id">Product</label>
                    <select id="listing_id" className="input w-full" value={formData.listing_id} onChange={(e) => setFormData({ ...formData, listing_id: Number(e.target.value) })}>
                        <option value={0}>{(productList.loading && products.length == 0) ? "Loading..." : "-- choose --"}</option>
                        {
                            products.map((p) => (
                                <option key={p.listingId} value={p.listingId}>{p.productName} ({Number(p.quantityAvailable)} {p.unit})</option>
                            ))
                        }
                    </select>
                    <span className="error-text" role="alert">{errorData.listing_id}</span>

                    <label className="label mt-4" htmlFor="zone_id">Service zone</label>
                    <select id="zone_id" className="input w-full" value={formData.zone_id} onChange={(e) => setFormData({ ...formData, zone_id: Number(e.target.value) })}>
                        <option value={0}>{(zoneList.loading && zones.length == 0) ? "Loading..." : "-- choose --"}</option>
                        {
                            zones.map((z) => (
                                <option key={z.zoneId} value={z.zoneId}>{z.zoneName}</option>
                            ))
                        }
                    </select>
                    <span className="error-text" role="alert">{errorData.zone_id}</span>
                    {
                        (productList.error || zoneList.error) ? (
                            <p className="error-text" role="alert">
                                {productList.error || zoneList.error} <button type="button" className="link" onClick={() => { productList.reload(); zoneList.reload() }}>Try again</button>
                            </p>
                        ) : (<></>)
                    }

                    <label className="label mt-4" htmlFor="quantity">Quantity</label>
                    <input id="quantity" className="input w-full" type="number" min="0" step="any" placeholder="e.g. 2" value={formData.quantity} onChange={(e) => setFormData({ ...formData, quantity: e.target.value })}></input>
                    <span className="error-text" role="alert">{errorData.quantity}</span>

                    <SubmitButton text="Send donation request" sending={sending} sendingText="Sending..." className="btn btn-primary w-full mt-5" />
                </form>
            </div>
        </div>
    )
}
