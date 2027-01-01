"use client"
import { useEffect, useState } from "react"
import axios from "axios"
import { API_URL, authHeader, getErrorMessage } from "@/lib/api"
import { Donation, Product, ProductSearchResult } from "@/lib/types"
import StatusBadge from "@/components/StatusBadge"
import Message from "@/components/Message"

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

    let [products, setProducts] = useState<Product[]>([])
    let [zoneId, setZoneId] = useState<number>(0)
    let [donations, setDonations] = useState<Donation[]>([])
    let [reload, setReload] = useState<number>(0)

    let [formData, setFormData] = useState<FormData>({ listing_id: 0, quantity: "" })
    let [errorData, setErrorData] = useState<ErrorData>({})
    let [success, setSuccess] = useState<string>("")
    let [error, setError] = useState<string>("")
    let [sending, setSending] = useState<boolean>(false)

    useEffect(() => {
        async function loadData() {
            try {
                const zone = await axios.get<{ selectedZone: { zoneId: number } | null }>(API_URL + "/users/selected-zone", authHeader())
                setZoneId((zone.data.selectedZone) ? zone.data.selectedZone.zoneId : 0)

                const mine = await axios.get<Donation[]>(API_URL + "/donations/my-donations", authHeader())
                setDonations(mine.data)

                const res = await axios.get<ProductSearchResult>(API_URL + "/products", { ...authHeader(), params: { limit: 100 } })
                setProducts(res.data.items)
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
        setSuccess("")
        setError("")
        setSending(true)

        try {
            await axios.post(API_URL + "/donations/user-donate", {
                listing_id: formData.listing_id,
                zone_id: zoneId,
                quantity: Number(formData.quantity),
            }, authHeader())

            setSuccess("Donation request submitted. An administrator will allocate it to an organization.")
            setFormData({ listing_id: 0, quantity: "" })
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
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                <form className="card p-6 h-fit" onSubmit={(e) => {
                    e.preventDefault()

                    // a second click while sending would create a second donation
                    if (!sending && Validate()) {
                        sendData()
                    }

                }}>
                    <h2 className="text-xl font-bold mb-3">Donate a product</h2>

                    <label className="label">Product</label>
                    <select className="input w-full" value={formData.listing_id} onChange={(e) => {
                        setFormData({ ...formData, listing_id: Number(e.target.value) })
                    }}>
                        <option value={0}>-- choose --</option>
                        {
                            products.map((p) => (
                                <option key={p.listingId} value={p.listingId}>{p.productName} (৳{p.systemPrice}, {Number(p.quantityAvailable)} {p.unit} left)</option>
                            ))
                        }
                    </select>
                    <span className="error-text">
                        {(errorData.listing_id) ? (<p>{errorData.listing_id}</p>) : (<p></p>)}
                    </span>

                    <label className="label mt-3">Quantity</label>
                    <input className="input w-full" type="number" min="0" step="any" placeholder="e.g. 2" value={formData.quantity} onChange={(e) => {
                        setFormData({ ...formData, quantity: e.target.value })
                    }}></input>
                    <span className="error-text">
                        {(errorData.quantity) ? (<p>{errorData.quantity}</p>) : (<p></p>)}
                    </span>

                    <input className="btn btn-primary mt-4" type="submit" disabled={sending} value={(sending) ? "Sending..." : "Donate"}></input>

                    <Message success={success} error={error} />
                </form>

                <div className="lg:col-span-2">
                    <h2 className="text-xl font-bold mb-3">My donations</h2>
                    {
                        (donations.length == 0) ? (<p className="text-muted">No donations yet.</p>) : (
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                {
                                    donations.map((d) => (
                                        <div key={d.donation_id} data-item={d.donation_id} className="card p-5">
                                            <div className="flex justify-between items-center">
                                                <p className="font-bold">{d.listing.productName}</p>
                                                <StatusBadge status={d.donation_status} />
                                            </div>
                                            <p className="text-sm text-muted">Quantity: {Number(d.quantity)} {d.listing.unit}</p>
                                            {(d.allocatedOrg) ? (<p className="text-sm text-muted">Allocated to: {d.allocatedOrg.org_name}</p>) : (<></>)}
                                            {(d.rejection_reason) ? (<p className="text-sm text-danger">Rejected: {d.rejection_reason}</p>) : (<></>)}
                                        </div>
                                    ))
                                }
                            </div>
                        )
                    }
                </div>
            </div>
        </div>
    )
}
