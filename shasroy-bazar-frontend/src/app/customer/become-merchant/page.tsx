"use client"
import { useEffect, useState } from "react"
import axios from "axios"
import { API_URL, authHeader, getErrorMessage, isNotFound } from "@/lib/api"
import { MerchantDocument } from "@/lib/types"
import Message from "@/components/Message"
import Icon from "@/components/Icon"

export type FormData = {
    businessName: string,
    businessCategory: string,
    contactPerson: string,
    contactPhone: string,
    tradeLicenseRef: string,
    pickupAddress: string,
    pickupInstructions: string,
}

export type ErrorData =
    {
        businessName?: string,
        businessCategory?: string,
        contactPerson?: string,
        contactPhone?: string,
    }

export type DocForm = {
    documentType: string,
    documentUrl: string,
}


export default function BecomeMerchantPage() {

    let [applied, setApplied] = useState<boolean>(false)
    let [documents, setDocuments] = useState<MerchantDocument[]>([])
    let [loaded, setLoaded] = useState<boolean>(false)
    let [reload, setReload] = useState<number>(0)

    let [formData, setFormData] = useState<FormData>({
        businessName: "",
        businessCategory: "",
        contactPerson: "",
        contactPhone: "",
        tradeLicenseRef: "",
        pickupAddress: "",
        pickupInstructions: "",
    })
    let [errorData, setErrorData] = useState<ErrorData>({})

    let [docForm, setDocForm] = useState<DocForm>({ documentType: "TRADE_LICENSE", documentUrl: "" })
    let [docError, setDocError] = useState<string>("")

    let [success, setSuccess] = useState<string>("")
    let [error, setError] = useState<string>("")

    useEffect(() => {
        async function loadData() {
            try {
                const res = await axios.get<{ documents: MerchantDocument[] }>(API_URL + "/merchants/documents", authHeader())
                setApplied(true)
                setDocuments(res.data.documents)
            }
            catch (err) {
                if (isNotFound(err)) {
                    setApplied(false)
                }
                else {
                    setError(getErrorMessage(err))
                }
            }
            finally {
                setLoaded(true)
            }
        }

        loadData()
    }, [reload])

    const Validate = () => {

        const errorObj: ErrorData = {}

        if (formData.businessName.trim().length == 0) {
            errorObj.businessName = "Business name is required"
        }

        if (formData.businessCategory.trim().length == 0) {
            errorObj.businessCategory = "Business category is required"
        }

        if (formData.contactPerson.trim().length == 0) {
            errorObj.contactPerson = "Contact person is required"
        }

        if (!/^01\d{9}$/.test(formData.contactPhone)) {
            errorObj.contactPhone = "Enter an 11-digit Bangladeshi number starting with 01"
        }

        setErrorData(errorObj)

        return Object.keys(errorObj).length === 0;
    }

    const sendData = async () => {
        setSuccess("")
        setError("")

        // optional fields are only sent when filled in
        const body: Record<string, string> = {
            businessName: formData.businessName.trim(),
            businessCategory: formData.businessCategory.trim(),
            contactPerson: formData.contactPerson.trim(),
            contactPhone: formData.contactPhone,
        }
        if (formData.tradeLicenseRef.trim()) body.tradeLicenseRef = formData.tradeLicenseRef.trim()
        if (formData.pickupAddress.trim()) body.pickupAddress = formData.pickupAddress.trim()
        if (formData.pickupInstructions.trim()) body.pickupInstructions = formData.pickupInstructions.trim()

        try {
            await axios.post(API_URL + "/merchants/register", body, authHeader())
            setSuccess("Application submitted. Now upload your business documents below.")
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


    // 0 = business information, 1 = documents, 2 = admin review
    const steps = ["Business information", "Documents", "Admin review"]
    const current = (!applied) ? 0 : (documents.length == 0) ? 1 : 2


    return (
        <div className="max-w-[1200px]">
            <div className="card p-6 sm:p-10">
                <div className="flex flex-wrap items-start justify-between gap-3 mb-6">
                    <div>
                        <h2 className="text-[28px] font-bold leading-tight">Create your merchant account</h2>
                        <p className="text-[15px] text-muted">Register your store to start selling in your zone.</p>
                    </div>
                    <span className="rounded-full bg-gold-tint text-gold-text text-xs font-semibold px-3.5 py-1.5">MERCHANT REGISTRATION</span>
                </div>

                <div className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-xl bg-mint-soft border border-mint-line p-4 mb-6">
                    {
                        steps.map((s, index) => (
                            <div key={s} className={(index < steps.length - 1) ? "flex items-center gap-3 sm:flex-1" : "flex items-center gap-3"}>
                                <span className={(index <= current)
                                    ? "size-8 shrink-0 rounded-full bg-primary text-white font-semibold flex items-center justify-center"
                                    : "size-8 shrink-0 rounded-full bg-surface border border-line text-muted font-semibold flex items-center justify-center"}>{index + 1}</span>
                                <span className={(index == current) ? "font-semibold text-primary" : "text-muted"}>{s}</span>
                                {(index < steps.length - 1) ? (<span className="hidden sm:block flex-1 h-px bg-mint-line"></span>) : (<></>)}
                            </div>
                        ))
                    }
                </div>

                <Message success={success} error={error} />

                {
                    (!loaded) ? (<p>Loading...</p>) : (applied) ? (
                        <>
                            <p className="bg-gold-tint border border-gold-line text-gold-text font-medium rounded-xl p-4 mb-5">
                                Your merchant application has been submitted. After an administrator approves it, use <b>Merchant login</b> with
                                your same mobile number and PIN.
                            </p>

                            <h3 className="card-title mb-3">Business documents ({documents.length})</h3>
                            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-5">
                                {
                                    documents.map((d) => (
                                        <a key={d.documentId} href={d.documentUrl} target="_blank" className="flex flex-col items-center text-center gap-1 rounded-xl bg-mint-soft border border-mint-line text-primary p-5 hover:border-primary">
                                            <Icon name="file" />
                                            <span className="font-semibold capitalize">{d.documentType.replaceAll("_", " ").toLowerCase()}</span>
                                            <span className="text-xs">View file</span>
                                        </a>
                                    ))
                                }
                            </div>

                            <div className="flex flex-wrap gap-3 items-start">
                                <select className="input" value={docForm.documentType} onChange={(e) => setDocForm({ ...docForm, documentType: e.target.value })}>
                                    <option value="TRADE_LICENSE">Trade licence</option>
                                    <option value="TIN_CERTIFICATE">TIN certificate</option>
                                    <option value="SHOP_PHOTO">Shop photo</option>
                                    <option value="OTHER">Other</option>
                                </select>
                                <input className="input flex-1 min-w-52" type="text" placeholder="Document link (https://...)" value={docForm.documentUrl} onChange={(e) => {
                                    setDocForm({ ...docForm, documentUrl: e.target.value })
                                }}></input>
                                <button className="btn btn-primary" onClick={submitDocument}>Submit document</button>
                            </div>
                            <span className="error-text">{docError}</span>
                        </>
                    ) : (
                        <form onSubmit={(e) => {
                            e.preventDefault()

                            if (Validate()) {
                                sendData()
                            }

                        }}>
                            <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
                                <div>
                                    <label className="label">Store / business name</label>
                                    <input className="input w-full" type="text" placeholder="Maisha Grocery Store" value={formData.businessName} onChange={(e) => {
                                        setFormData({ ...formData, businessName: e.target.value })
                                    }}></input>
                                    <span className="error-text">{errorData.businessName}</span>
                                </div>

                                <div>
                                    <label className="label">Business type</label>
                                    <input className="input w-full" type="text" placeholder="e.g. Grocery, Pharmacy, Bakery" value={formData.businessCategory} onChange={(e) => {
                                        setFormData({ ...formData, businessCategory: e.target.value })
                                    }}></input>
                                    <span className="error-text">{errorData.businessCategory}</span>
                                </div>

                                <div>
                                    <label className="label">Trade licence no. (optional)</label>
                                    <input className="input w-full" type="text" placeholder="e.g. TRAD/DNCC/012345" value={formData.tradeLicenseRef} onChange={(e) => {
                                        setFormData({ ...formData, tradeLicenseRef: e.target.value })
                                    }}></input>
                                </div>

                                <div>
                                    <label className="label">Owner full name</label>
                                    <input className="input w-full" type="text" placeholder="Full name as on NID" value={formData.contactPerson} onChange={(e) => {
                                        setFormData({ ...formData, contactPerson: e.target.value })
                                    }}></input>
                                    <span className="error-text">{errorData.contactPerson}</span>
                                </div>

                                <div>
                                    <label className="label">Mobile number</label>
                                    <input className="input w-full" type="text" placeholder="01XXXXXXXXX" value={formData.contactPhone} onChange={(e) => {
                                        setFormData({ ...formData, contactPhone: e.target.value })
                                    }}></input>
                                    <span className="error-text">{errorData.contactPhone}</span>
                                </div>

                                <div>
                                    <label className="label">Pickup instructions (optional)</label>
                                    <input className="input w-full" type="text" placeholder="e.g. Come to the back gate" value={formData.pickupInstructions} onChange={(e) => {
                                        setFormData({ ...formData, pickupInstructions: e.target.value })
                                    }}></input>
                                </div>

                                <div className="md:col-span-3">
                                    <label className="label">Store address (optional)</label>
                                    <input className="input w-full" type="text" placeholder="House, road, block, area" value={formData.pickupAddress} onChange={(e) => {
                                        setFormData({ ...formData, pickupAddress: e.target.value })
                                    }}></input>
                                </div>
                            </div>

                            <div className="flex justify-end mt-6">
                                <input className="btn btn-primary" type="submit" value="Continue to documents"></input>
                            </div>
                        </form>
                    )
                }
            </div>
        </div>
    )
}
