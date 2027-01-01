"use client"
import { useState } from "react"
import axios from "axios"
import { API_URL, authHeader } from "@/lib/api"
import useFetch from "@/hooks/useFetch"
import useSend from "@/hooks/useSend"
import { Merchant, MerchantDocument } from "@/lib/types"
import StatusBadge from "@/components/StatusBadge"
import { useToast } from "@/components/Toast"
import ListState from "@/components/ListState"
import SubmitButton from "@/components/SubmitButton"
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

    const showToast = useToast()

    // two forms on one page: each has its own sending state and error
    const pickup = useSend()
    const upload = useSend()

    const profile = useFetch<{ merchant: Merchant }>("/merchants/profile")
    const files = useFetch<{ documents: MerchantDocument[] }>("/merchants/documents")

    // empty until something is typed, then it holds the new values
    let [edited, setEdited] = useState<PickupForm | null>(null)
    let [pickupError, setPickupError] = useState<string>("")
    let [docForm, setDocForm] = useState<DocForm>({ documentType: "TRADE_LICENSE", documentUrl: "" })
    let [docError, setDocError] = useState<string>("")

    const merchant = profile.data?.merchant
    const documents = files.data?.documents ?? []

    const pickupForm: PickupForm = edited ?? {
        pickupAddress: merchant?.pickupAddress ?? "",
        pickupInstructions: merchant?.pickupInstructions ?? "",
    }

    async function savePickup() {
        pickup.clearError()

        if (pickupForm.pickupAddress.trim().length == 0) {
            setPickupError("Pickup address is required")
            return
        }
        setPickupError("")

        const ok = await pickup.send(() => axios.patch(API_URL + "/merchants/pickup-info", {
            pickupAddress: pickupForm.pickupAddress.trim(),
            pickupInstructions: pickupForm.pickupInstructions.trim(),
        }, authHeader()))

        if (ok) {
            showToast("Pickup information saved.")
            profile.reload()
        }
    }

    async function submitDocument() {
        upload.clearError()

        if (!docForm.documentUrl.startsWith("http://") && !docForm.documentUrl.startsWith("https://")) {
            setDocError("Enter a link starting with http:// or https://")
            return
        }
        setDocError("")

        const ok = await upload.send(() => axios.post(API_URL + "/merchants/documents", docForm, authHeader()))

        if (ok) {
            showToast("Document submitted.")
            setDocForm({ ...docForm, documentUrl: "" })
            files.reload()
        }
    }


    if (!merchant) {
        return (
            <div className="card">
                <ListState loading={profile.loading} error={profile.error} count={0} emptyText="No store found." onRetry={profile.reload} />
            </div>
        )
    }

    return (
        <div>
            <Message error={pickup.error} />

            <div className="card overflow-hidden mb-6">
                <div className="relative h-32 bg-mint overflow-hidden">
                    <span className="absolute right-44 top-10 size-30 rounded-full bg-mint-line"></span>
                    <span className="absolute -right-10 -top-16 size-72 rounded-full bg-gold-tint"></span>
                </div>
                <div className="flex flex-wrap items-center gap-5 p-6">
                    <span className="size-20 rounded-2xl bg-mint text-primary text-3xl font-bold uppercase flex items-center justify-center">{merchant.businessName.substring(0, 2)}</span>
                    <div>
                        <div className="flex flex-wrap items-center gap-3">
                            <h2 className="text-[28px] font-bold leading-tight">{merchant.businessName}</h2>
                            <StatusBadge status={merchant.status} />
                        </div>
                        <p className="text-muted">
                            {merchant.businessCategory} {(merchant.reviewedAt) ? "· Merchant since " + new Date(merchant.reviewedAt).toLocaleDateString("en-GB", { month: "short", year: "numeric" }) : ""}
                        </p>
                    </div>
                    {/* the button is above the form, so it names the form that it sends */}
                    <button className="btn btn-primary ml-auto" type="submit" form="pickup-form" disabled={pickup.sending}>{(pickup.sending) ? "Saving..." : "Save pickup info"}</button>
                </div>
            </div>

            <div className="grid grid-cols-1 xl:grid-cols-3 gap-6 items-start">
                <div className="card p-6 xl:col-span-2">
                    <h3 className="card-title mb-4">Store information</h3>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-x-5 gap-y-4">
                        <div><p className="label">Store name</p><p className="input flex items-center bg-page">{merchant.businessName}</p></div>
                        <div><p className="label">Category</p><p className="input flex items-center bg-page">{merchant.businessCategory}</p></div>
                        <div><p className="label">Contact person</p><p className="input flex items-center bg-page">{merchant.contactPerson}</p></div>
                        <div><p className="label">Mobile number</p><p className="input flex items-center bg-page">{merchant.contactPhone}</p></div>
                        <div className="md:col-span-2"><p className="label">Trade licence no.</p><p className="input flex items-center bg-page">{merchant.tradeLicenseRef ?? "Not given"}</p></div>

                        <form id="pickup-form" className="md:col-span-2 flex flex-col gap-4" onSubmit={(e) => {
                            e.preventDefault()
                            savePickup()
                        }}>
                            <div>
                                <label className="label" htmlFor="pickupAddress">Pickup address</label>
                                <input className="input w-full" type="text" id="pickupAddress" placeholder="House, road, block, area" value={pickupForm.pickupAddress} onChange={(e) => setEdited({ ...pickupForm, pickupAddress: e.target.value })}></input>
                                <span className="error-text">{pickupError}</span>
                            </div>
                            <div>
                                <label className="label" htmlFor="pickupInstructions">Pickup instructions for customers</label>
                                <textarea className="input w-full" id="pickupInstructions" rows={3} value={pickupForm.pickupInstructions} onChange={(e) => setEdited({ ...pickupForm, pickupInstructions: e.target.value })}></textarea>
                            </div>
                        </form>
                    </div>
                </div>

                <div className="card p-6">
                    <h3 className="card-title mb-2">Verification documents</h3>
                    <ListState loading={files.loading} error={files.error} count={documents.length} emptyText="No documents yet." onRetry={files.reload} />
                    {
                        documents.map((d) => (
                            <div key={d.documentId} className="flex items-center justify-between border-b border-line py-3">
                                <span>{d.documentType.replaceAll("_", " ").toLowerCase()}</span>
                                <a href={d.documentUrl} target="_blank" className="link text-[13px]">View file</a>
                            </div>
                        ))
                    }

                    <form onSubmit={(e) => {
                        e.preventDefault()
                        submitDocument()
                    }}>
                        <label className="label mt-5" htmlFor="documentType">Add a document</label>
                        <select className="input w-full mb-2" id="documentType" value={docForm.documentType} onChange={(e) => setDocForm({ ...docForm, documentType: e.target.value })}>
                            <option value="TRADE_LICENSE">Trade licence</option>
                            <option value="TIN_CERTIFICATE">TIN certificate</option>
                            <option value="SHOP_PHOTO">Shop photo</option>
                            <option value="OTHER">Other</option>
                        </select>
                        <input className="input w-full" type="text" aria-label="Document link" placeholder="Document link (https://...)" value={docForm.documentUrl} onChange={(e) => setDocForm({ ...docForm, documentUrl: e.target.value })}></input>
                        <span className="error-text">{docError}</span>
                        <Message error={upload.error} />
                        <SubmitButton className="btn btn-mint w-full mt-3" text="Submit document" sending={upload.sending} sendingText="Sending..." />
                    </form>
                </div>
            </div>
        </div>
    )
}
