"use client"
import { useState } from "react"
import axios from "axios"
import Link from "next/link"
import { API_URL, authHeader } from "@/lib/api"
import { checkNewPin, pinHint } from "@/lib/pinRules"
import useFetch from "@/hooks/useFetch"
import useSend from "@/hooks/useSend"
import { MerchantApplication, MerchantDocument } from "@/lib/types"
import { useToast } from "@/components/Toast"
import ListState from "@/components/ListState"
import SubmitButton from "@/components/SubmitButton"
import Message from "@/components/Message"
import Icon from "@/components/Icon"
import StatusBadge from "@/components/StatusBadge"

export type FormData = {
    businessName: string,
    businessCategory: string,
    contactPerson: string,
    contactPhone: string,
    pin: string,
    confirmPin: string,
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
        pin?: string,
        confirmPin?: string,
    }

export type DocForm = {
    documentType: string,
    documentUrl: string,
}


export default function BecomeMerchantPage() {

    const showToast = useToast()
    const { sending, error, send, clearError } = useSend()

    const store = useFetch<{ application: MerchantApplication | null }>("/merchants/application")
    const application = store.data?.application

    // documents exist only after the application was sent
    const files = useFetch<{ documents: MerchantDocument[] }>((application) ? "/merchants/documents" : null)
    const documents = files.data?.documents ?? []

    let [formData, setFormData] = useState<FormData>({
        businessName: "",
        businessCategory: "",
        contactPerson: "",
        contactPhone: "",
        pin: "",
        confirmPin: "",
        tradeLicenseRef: "",
        pickupAddress: "",
        pickupInstructions: "",
    })
    let [errorData, setErrorData] = useState<ErrorData>({})
    // true shows the PIN as plain text, so the user can check what they typed (S17)
    let [showPin, setShowPin] = useState<boolean>(false)
    // the Confirm PIN box has its own eye, so each box is shown or hidden by itself (S17)
    let [showConfirmPin, setShowConfirmPin] = useState<boolean>(false)

    let [docForm, setDocForm] = useState<DocForm>({ documentType: "TRADE_LICENSE", documentUrl: "" })
    let [docError, setDocError] = useState<string>("")

    let [correcting, setCorrecting] = useState<boolean>(false)

    // the store number and merchant PIN, used by both forms below
    function checkStoreLogin(errorObj: ErrorData) {
        if (!/^01\d{9}$/.test(formData.contactPhone)) {
            errorObj.contactPhone = "Enter an 11-digit Bangladeshi number starting with 01"
        }

        const pinError = checkNewPin(formData.pin, [formData.contactPhone])
        if (pinError) {
            errorObj.pin = pinError
        }

        if (formData.confirmPin != formData.pin) {
            errorObj.confirmPin = "The two PINs are not the same"
        }
    }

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

        checkStoreLogin(errorObj)

        setErrorData(errorObj)

        return Object.keys(errorObj).length === 0;
    }

    const sendData = async () => {
        // optional fields are only sent when filled in
        const body: Record<string, string> = {
            businessName: formData.businessName.trim(),
            businessCategory: formData.businessCategory.trim(),
            contactPerson: formData.contactPerson.trim(),
            contactPhone: formData.contactPhone,
            pin: formData.pin,
        }
        if (formData.tradeLicenseRef.trim()) body.tradeLicenseRef = formData.tradeLicenseRef.trim()
        if (formData.pickupAddress.trim()) body.pickupAddress = formData.pickupAddress.trim()
        if (formData.pickupInstructions.trim()) body.pickupInstructions = formData.pickupInstructions.trim()

        const ok = await send(() => axios.post(API_URL + "/merchants/register", body, authHeader()))

        if (ok) {
            showToast((correcting) ? "Application sent again. An administrator will check it." : "Application submitted. Now upload your business documents below.")
            setCorrecting(false)
            // Next.js keeps a visited page in memory, so the PIN is cleared
            setFormData({ ...formData, pin: "", confirmPin: "" })
            store.reload()
        }
    }

    // a rejected application opens again with the old answers. Only the PIN is typed again
    function correctApplication(old: MerchantApplication) {
        clearError()
        setErrorData({})
        setFormData({
            businessName: old.businessName,
            businessCategory: old.businessCategory,
            contactPerson: old.contactPerson,
            contactPhone: old.contactPhone,
            pin: "",
            confirmPin: "",
            tradeLicenseRef: old.tradeLicenseRef ?? "",
            pickupAddress: old.pickupAddress ?? "",
            pickupInstructions: old.pickupInstructions ?? "",
        })
        setCorrecting(true)
    }

    // stores from before the separate merchant login choose their number and PIN here
    async function saveStoreLogin() {
        const errorObj: ErrorData = {}
        checkStoreLogin(errorObj)
        setErrorData(errorObj)

        if (Object.keys(errorObj).length > 0) {
            return
        }

        const ok = await send(() => axios.post(API_URL + "/merchants/store-login", { contactPhone: formData.contactPhone, pin: formData.pin }, authHeader()))

        if (ok) {
            showToast("Saved. Use this number and PIN for Merchant login.")
            setFormData({ ...formData, pin: "", confirmPin: "" })
            store.reload()
        }
    }

    async function submitDocument() {
        if (!docForm.documentUrl.startsWith("http://") && !docForm.documentUrl.startsWith("https://")) {
            setDocError("Enter a link starting with http:// or https://")
            return
        }
        setDocError("")

        const ok = await send(() => axios.post(API_URL + "/merchants/documents", docForm, authHeader()))

        if (ok) {
            showToast("Document submitted.")
            setDocForm({ ...docForm, documentUrl: "" })
            files.reload()
        }
    }


    // 0 = business information, 1 = documents, 2 = admin review
    const steps = ["Business information", "Documents", "Admin review"]
    const status = application?.status ?? ""
    const current = (!application || correcting) ? 0 : (status == "pending" && files.data?.documents.length == 0) ? 1 : 2


    // the store number and merchant PIN fields, used by both forms below
    const storeLoginFields = (
        <>
            <div>
                <label className="label" htmlFor="contactPhone">Store mobile number</label>
                <input className="input w-full" type="text" id="contactPhone" placeholder="01XXXXXXXXX" value={formData.contactPhone} onChange={(e) => {
                    setFormData({ ...formData, contactPhone: e.target.value })
                }}></input>
                <span className="text-sm text-muted">Not your customer number. You use it for Merchant login, and customers see it on their orders.</span>
                <span className="error-text">{errorData.contactPhone}</span>
            </div>

            <div>
                <label className="label" htmlFor="pin">Merchant PIN</label>
                <div className="relative">
                    <input className="input w-full pr-12 [&::-ms-reveal]:hidden" type={(showPin) ? "text" : "password"} id="pin" autoComplete="new-password" inputMode="numeric" maxLength={6} placeholder="6 digits" value={formData.pin} onChange={(e) => {
                        setFormData({ ...formData, pin: e.target.value })
                    }}></input>
                    <button type="button" className="absolute right-3 top-1/2 -translate-y-1/2 flex text-muted cursor-pointer hover:text-primary" aria-label={(showPin) ? "Hide PIN" : "Show PIN"} title={(showPin) ? "Hide PIN" : "Show PIN"} onClick={() => {
                        setShowPin(!showPin)
                    }}><Icon name={(showPin) ? "eyeOff" : "eye"} /></button>
                </div>
                <span className="text-sm text-muted">{pinHint} Different from your customer PIN.</span>
                <span className="error-text">{errorData.pin}</span>
            </div>

            <div>
                <label className="label" htmlFor="confirmPin">Merchant PIN again</label>
                <div className="relative">
                    <input className="input w-full pr-12 [&::-ms-reveal]:hidden" type={(showConfirmPin) ? "text" : "password"} id="confirmPin" autoComplete="new-password" inputMode="numeric" maxLength={6} placeholder="6 digits" value={formData.confirmPin} onChange={(e) => {
                        setFormData({ ...formData, confirmPin: e.target.value })
                    }}></input>
                    <button type="button" className="absolute right-3 top-1/2 -translate-y-1/2 flex text-muted cursor-pointer hover:text-primary" aria-label={(showConfirmPin) ? "Hide PIN" : "Show PIN"} title={(showConfirmPin) ? "Hide PIN" : "Show PIN"} onClick={() => {
                        setShowConfirmPin(!showConfirmPin)
                    }}><Icon name={(showConfirmPin) ? "eyeOff" : "eye"} /></button>
                </div>
                <span className="error-text">{errorData.confirmPin}</span>
            </div>
        </>
    )


    return (
        <div className="max-w-[1200px]">
            <div className="card p-6 sm:p-10">
                <div className="flex flex-wrap items-start justify-between gap-3 mb-6">
                    <div>
                        <h2 className="text-[28px] font-bold leading-tight">Create your merchant account</h2>
                        <p className="text-base text-muted">Register your store to start selling in your zone.</p>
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

                <Message error={error} />

                {
                    (!store.data) ? (
                        <ListState loading={store.loading} error={store.error} count={0} emptyText="" onRetry={store.reload} />
                    ) : (application && !correcting) ? (
                        <>
                            <div className="bg-gold-tint border border-gold-line rounded-xl p-4 mb-5">
                                <div className="flex flex-wrap items-center gap-3 mb-1">
                                    <p className="font-semibold">{application.businessName}</p>
                                    <StatusBadge status={status} />
                                </div>
                                {
                                    (status == "pending") ? (
                                        <p>An administrator is checking your application. After the approval, use <b>Merchant login</b> with your store number and merchant PIN.</p>
                                    ) : (status == "approved") ? (
                                        <p>Your store is approved. {(application.hasStoreLogin) ? "Open it with your merchant PIN." : "Choose its number and PIN below to open it."}</p>
                                    ) : (status == "rejected") ? (
                                        <p>Your application was not accepted. {(application.reviewReason) ? "Reason: " + application.reviewReason + ". " : ""}Correct it and send it again.</p>
                                    ) : (
                                        <p>
                                            Your store cannot be opened now. {(application.reviewReason) ? "Reason: " + application.reviewReason + ". " : ""}
                                            <Link href="/complaints" className="link">Contact support</Link>
                                        </p>
                                    )
                                }
                                {
                                    (status == "approved" && application.hasStoreLogin) ? (
                                        <Link href="/login?as=merchant" className="btn btn-primary mt-3">Switch to my store</Link>
                                    ) : (status == "rejected") ? (
                                        <button className="btn btn-primary mt-3" onClick={() => correctApplication(application)}>Correct and send again</button>
                                    ) : (<></>)
                                }
                            </div>

                            {
                                (!application.hasStoreLogin && status != "rejected") ? (
                                    <form className="border border-line rounded-xl p-5 mb-5" onSubmit={(e) => {
                                        e.preventDefault()

                                        saveStoreLogin()

                                    }}>
                                        <h3 className="card-title">Set up your store login</h3>
                                        <p className="text-muted mb-4">Your store now has its own number and PIN. You can choose them once.</p>
                                        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">{storeLoginFields}</div>
                                        <SubmitButton className="btn btn-primary mt-4" text="Save store login" sending={sending} />
                                    </form>
                                ) : (<></>)
                            }

                            <h3 className="card-title mb-3">Business documents ({documents.length})</h3>
                            <ListState loading={files.loading} error={files.error} count={documents.length} emptyText="No documents yet. Add your trade licence below." onRetry={files.reload} />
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

                            <form className="flex flex-wrap gap-3 items-start" onSubmit={(e) => {
                                e.preventDefault()
                                submitDocument()
                            }}>
                                <select className="input" aria-label="Document type" value={docForm.documentType} onChange={(e) => setDocForm({ ...docForm, documentType: e.target.value })}>
                                    <option value="TRADE_LICENSE">Trade licence</option>
                                    <option value="TIN_CERTIFICATE">TIN certificate</option>
                                    <option value="SHOP_PHOTO">Shop photo</option>
                                    <option value="OTHER">Other</option>
                                </select>
                                <input className="input flex-1 min-w-52" type="text" aria-label="Document link" placeholder="Document link (https://...)" value={docForm.documentUrl} onChange={(e) => {
                                    setDocForm({ ...docForm, documentUrl: e.target.value })
                                }}></input>
                                <SubmitButton text="Submit document" sending={sending} sendingText="Sending..." />
                            </form>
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

                                {storeLoginFields}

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

                            <div className="flex justify-end gap-3 mt-6">
                                {(correcting) ? (<button className="btn btn-white" type="button" disabled={sending} onClick={() => { setCorrecting(false); clearError() }}>Cancel</button>) : (<></>)}
                                <SubmitButton text={(correcting) ? "Send again" : "Continue to documents"} sending={sending} sendingText="Sending..." />
                            </div>
                        </form>
                    )
                }
            </div>
        </div>
    )
}
