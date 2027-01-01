"use client"
import { useEffect, useState } from "react"
import axios from "axios"
import { API_URL, authHeader, getErrorMessage } from "@/lib/api"
import { Donation, Product } from "@/lib/types"
import StatusBadge from "@/components/StatusBadge"
import Message from "@/components/Message"
import StatCard from "@/components/StatCard"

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

    let [products, setProducts] = useState<Product[]>([])
    let [zones, setZones] = useState<MerchantZone[]>([])
    let [donations, setDonations] = useState<Donation[]>([])
    let [reload, setReload] = useState<number>(0)

    let [formData, setFormData] = useState<FormData>({ listing_id: 0, zone_id: 0, quantity: "" })
    let [errorData, setErrorData] = useState<ErrorData>({})
    let [success, setSuccess] = useState<string>("")
    let [error, setError] = useState<string>("")
    let [sending, setSending] = useState<boolean>(false)

    useEffect(() => {
        async function loadData() {
            try {
                const prod = await axios.get<Product[]>(API_URL + "/products/my", authHeader())
                // only approved, active listings can be donated
                setProducts(prod.data.filter((p) => p.moderationStatus == "APPROVED" && p.listingStatus == "ACTIVE"))

                const z = await axios.get<{ zones: MerchantZone[] }>(API_URL + "/merchants/zones", authHeader())
                setZones(z.data.zones.filter((x) => x.zoneStatus == "active"))

                const res = await axios.get<Donation[]>(API_URL + "/donations/merchant-donations", authHeader())
                setDonations(res.data)
            }
            catch (err) {
                setError(getErrorMessage(err))
            }
        }

        loadData()
    }, [reload])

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
        setSuccess("")
        setError("")
        setSending(true)

        try {
            await axios.post(API_URL + "/donations/merchant-donate", { ...formData, quantity: Number(formData.quantity) }, authHeader())
            setSuccess("Donation submitted. An administrator will allocate it to a verified organization.")
            setFormData({ ...formData, listing_id: 0, quantity: "" })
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
            <Message success={success} error={error} />

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-5 mb-6">
                <StatCard label="Units donated" value={donations.filter((d) => d.donation_status == "delivered").reduce((sum, d) => sum + Number(d.quantity), 0)} color="mint" />
                <StatCard label="Organisations helped" value={new Set(donations.filter((d) => d.allocatedOrg).map((d) => d.allocatedOrg?.org_id)).size} />
                <StatCard label="Waiting" value={donations.filter((d) => d.donation_status == "pending" || d.donation_status == "allocated").length} color="gold" />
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
                    {(donations.length == 0) ? (<p className="text-muted p-6">No donations yet.</p>) : (<></>)}
                </div>

                <form className="card p-6" onSubmit={(e) => {
                    e.preventDefault()

                    // a second click while sending would create a second donation
                    if (!sending && Validate()) {
                        sendData()
                    }

                }}>
                    <h2 className="text-xl font-bold mb-1">Donate food</h2>
                    <p className="text-muted mb-4">Pick near-expiry items that are still safe to eat. An administrator sends them to a verified organisation.</p>

                    <label className="label">Product</label>
                    <select className="input w-full" value={formData.listing_id} onChange={(e) => setFormData({ ...formData, listing_id: Number(e.target.value) })}>
                        <option value={0}>-- choose --</option>
                        {
                            products.map((p) => (
                                <option key={p.listingId} value={p.listingId}>{p.productName} ({Number(p.quantityAvailable)} {p.unit})</option>
                            ))
                        }
                    </select>
                    <span className="error-text">{errorData.listing_id}</span>

                    <label className="label mt-4">Service zone</label>
                    <select className="input w-full" value={formData.zone_id} onChange={(e) => setFormData({ ...formData, zone_id: Number(e.target.value) })}>
                        <option value={0}>-- choose --</option>
                        {
                            zones.map((z) => (
                                <option key={z.zoneId} value={z.zoneId}>{z.zoneName}</option>
                            ))
                        }
                    </select>
                    <span className="error-text">{errorData.zone_id}</span>

                    <label className="label mt-4">Quantity</label>
                    <input className="input w-full" type="number" min="0" step="any" placeholder="e.g. 2" value={formData.quantity} onChange={(e) => setFormData({ ...formData, quantity: e.target.value })}></input>
                    <span className="error-text">{errorData.quantity}</span>

                    <input className="btn btn-primary w-full mt-5" type="submit" disabled={sending} value={(sending) ? "Sending..." : "Send donation request"}></input>
                </form>
            </div>
        </div>
    )
}
