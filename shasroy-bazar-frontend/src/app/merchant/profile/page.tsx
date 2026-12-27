"use client"
import { useEffect, useState } from "react"
import axios from "axios"
import { API_URL, authHeader, getErrorMessage } from "@/lib/api"
import { Merchant, MerchantDocument } from "@/lib/types"
import StatusBadge from "@/components/StatusBadge"
import Message from "@/components/Message"

export type PickupForm = {
    pickupAddress: string,
    pickupInstructions: string,
}

export type DocForm = {
    documentType: string,
    documentUrl: string,
}


export default function MerchantProfilePage() {

    let [merchant, setMerchant] = useState<Merchant | null>(null)
    let [documents, setDocuments] = useState<MerchantDocument[]>([])
    let [reload, setReload] = useState<number>(0)

    let [pickupForm, setPickupForm] = useState<PickupForm>({ pickupAddress: "", pickupInstructions: "" })
    let [pickupError, setPickupError] = useState<string>("")
    let [docForm, setDocForm] = useState<DocForm>({ documentType: "TRADE_LICENSE", documentUrl: "" })
    let [docError, setDocError] = useState<string>("")

    let [success, setSuccess] = useState<string>("")
    let [error, setError] = useState<string>("")

    useEffect(() => {
        async function loadData() {
            try {
                const res = await axios.get<{ merchant: Merchant }>(API_URL + "/merchants/profile", authHeader())
                setMerchant(res.data.merchant)
                setPickupForm({
                    pickupAddress: res.data.merchant.pickupAddress ?? "",
                    pickupInstructions: res.data.merchant.pickupInstructions ?? "",
                })

                const docs = await axios.get<{ documents: MerchantDocument[] }>(API_URL + "/merchants/documents", authHeader())
                setDocuments(docs.data.documents)
            }
            catch (err) {
                setError(getErrorMessage(err))
            }
        }

        loadData()
    }, [reload])

    async function savePickup() {
        setSuccess("")
        setError("")

        if (pickupForm.pickupAddress.trim().length == 0) {
            setPickupError("Pickup address is required")
            return
        }
        setPickupError("")

        try {
            await axios.patch(API_URL + "/merchants/pickup-info", {
                pickupAddress: pickupForm.pickupAddress.trim(),
                pickupInstructions: pickupForm.pickupInstructions.trim(),
            }, authHeader())
            setSuccess("Pickup information saved.")
            setReload(reload + 1)
        }
        catch (err) {
            setError(getErrorMessage(err))
        }
    }

    async function submitDocument() {
        setSuccess("")
        setError("")

        if (!docForm.documentUrl.startsWith("http://") && !docForm.documentUrl.startsWith("https://")) {
            setDocError("Enter a link starting with http:// or https://")
            return
        }
        setDocError("")

        try {
            await axios.post(API_URL + "/merchants/documents", docForm, authHeader())
            setSuccess("Document submitted.")
            setDocForm({ ...docForm, documentUrl: "" })
            setReload(reload + 1)
        }
        catch (err) {
            setError(getErrorMessage(err))
        }
    }


    return (
        <div>
            <Message success={success} error={error} />

            <div className="card overflow-hidden mb-6">
                <div className="relative h-32 bg-mint overflow-hidden">
                    <span className="absolute right-44 top-10 size-30 rounded-full bg-mint-line"></span>
                    <span className="absolute -right-10 -top-16 size-72 rounded-full bg-gold-tint"></span>
                </div>
                <div className="flex flex-wrap items-center gap-5 p-6">
                    <span className="size-20 rounded-2xl bg-mint text-primary text-3xl font-bold uppercase flex items-center justify-center">{merchant?.businessName.substring(0, 2)}</span>
                    <div>
                        <div className="flex flex-wrap items-center gap-3">
                            <h2 className="text-[28px] font-bold leading-tight">{merchant?.businessName}</h2>
                            {(merchant) ? (<StatusBadge status={merchant.status} />) : (<></>)}
                        </div>
                        <p className="text-muted">
                            {merchant?.businessCategory} {(merchant?.reviewedAt) ? "· Merchant since " + new Date(merchant.reviewedAt).toLocaleDateString("en-GB", { month: "short", year: "numeric" }) : ""}
                        </p>
                    </div>
                    <button className="btn btn-primary ml-auto" onClick={savePickup}>Save pickup info</button>
                </div>
            </div>

            <div className="grid grid-cols-1 xl:grid-cols-3 gap-6 items-start">
                <div className="card p-6 xl:col-span-2">
                    <h3 className="card-title mb-4">Store information</h3>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-x-5 gap-y-4">
                        <div><p className="label">Store name</p><p className="input flex items-center bg-page">{merchant?.businessName}</p></div>
                        <div><p className="label">Category</p><p className="input flex items-center bg-page">{merchant?.businessCategory}</p></div>
                        <div><p className="label">Contact person</p><p className="input flex items-center bg-page">{merchant?.contactPerson}</p></div>
                        <div><p className="label">Mobile number</p><p className="input flex items-center bg-page">{merchant?.contactPhone}</p></div>
                        <div className="md:col-span-2"><p className="label">Trade licence no.</p><p className="input flex items-center bg-page">{merchant?.tradeLicenseRef ?? "Not given"}</p></div>

                        <div className="md:col-span-2">
                            <label className="label">Pickup address</label>
                            <input className="input w-full" type="text" placeholder="House, road, block, area" value={pickupForm.pickupAddress} onChange={(e) => setPickupForm({ ...pickupForm, pickupAddress: e.target.value })}></input>
                            <span className="error-text">{pickupError}</span>
                        </div>
                        <div className="md:col-span-2">
                            <label className="label">Pickup instructions for customers</label>
                            <textarea className="input w-full" rows={3} value={pickupForm.pickupInstructions} onChange={(e) => setPickupForm({ ...pickupForm, pickupInstructions: e.target.value })}></textarea>
                        </div>
                    </div>
                </div>

                <div className="card p-6">
                    <h3 className="card-title mb-2">Verification documents</h3>
                    {(documents.length == 0) ? (<p className="text-muted">No documents yet.</p>) : (<></>)}
                    {
                        documents.map((d) => (
                            <div key={d.documentId} className="flex items-center justify-between border-b border-line py-3">
                                <span>{d.documentType.replaceAll("_", " ").toLowerCase()}</span>
                                <a href={d.documentUrl} target="_blank" className="link text-[13px]">View file</a>
                            </div>
                        ))
                    }

                    <label className="label mt-5">Add a document</label>
                    <select className="input w-full mb-2" value={docForm.documentType} onChange={(e) => setDocForm({ ...docForm, documentType: e.target.value })}>
                        <option value="TRADE_LICENSE">Trade licence</option>
                        <option value="TIN_CERTIFICATE">TIN certificate</option>
                        <option value="SHOP_PHOTO">Shop photo</option>
                        <option value="OTHER">Other</option>
                    </select>
                    <input className="input w-full" type="text" placeholder="Document link (https://...)" value={docForm.documentUrl} onChange={(e) => setDocForm({ ...docForm, documentUrl: e.target.value })}></input>
                    <span className="error-text">{docError}</span>
                    <button className="btn btn-mint w-full mt-3" onClick={submitDocument}>Submit document</button>
                </div>
            </div>
        </div>
    )
}
