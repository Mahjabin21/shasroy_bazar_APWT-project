"use client"
import { useEffect, useState } from "react"
import axios from "axios"
import { API_URL, authHeader, getErrorMessage, isNotFound } from "@/lib/api"
import Message from "@/components/Message"
import StatusBadge from "@/components/StatusBadge"

export type FormData = {
    nidNumber: string,
    nidFrontUrl: string,
    nidBackUrl: string,
    selfieUrl: string,
    consent: boolean,
}

export type ErrorData =
    {
        nidNumber?: string,
        nidFrontUrl?: string,
        nidBackUrl?: string,
        selfieUrl?: string,
        consent?: string,
    }


function isUrl(text: string): boolean {
    return text.startsWith("http://") || text.startsWith("https://")
}


export default function EkycPage() {

    let [status, setStatus] = useState<string>("")
    let [reload, setReload] = useState<number>(0)

    let [formData, setFormData] = useState<FormData>({
        nidNumber: "",
        nidFrontUrl: "",
        nidBackUrl: "",
        selfieUrl: "",
        consent: false,
    })

    let [errorData, setErrorData] = useState<ErrorData>({})
    let [success, setSuccess] = useState<string>("")
    let [error, setError] = useState<string>("")
    let [sending, setSending] = useState<boolean>(false)

    useEffect(() => {
        async function loadData() {
            try {
                const res = await axios.get<{ verificationStatus: string }>(API_URL + "/ekyc/status", authHeader())
                setStatus(res.data.verificationStatus)
            }
            catch (err) {
                setStatus((isNotFound(err)) ? "not submitted" : "unknown")
            }
        }

        loadData()
    }, [reload])

    const Validate = () => {

        const errorObj: ErrorData = {}

        if (!/^(?:\d{10}|\d{13}|\d{17})$/.test(formData.nidNumber)) {
            errorObj.nidNumber = "NID number must have 10, 13 or 17 digits"
        }

        if (!isUrl(formData.nidFrontUrl)) {
            errorObj.nidFrontUrl = "Enter a link starting with http:// or https://"
        }

        if (!isUrl(formData.nidBackUrl)) {
            errorObj.nidBackUrl = "Enter a link starting with http:// or https://"
        }

        if (!isUrl(formData.selfieUrl)) {
            errorObj.selfieUrl = "Enter a link starting with http:// or https://"
        }

        if (formData.consent == false) {
            errorObj.consent = "eKYC consent is required"
        }

        setErrorData(errorObj)

        return Object.keys(errorObj).length === 0;
    }

    const sendData = async () => {
        setSuccess("")
        setError("")
        setSending(true)

        try {
            await axios.post(API_URL + "/ekyc/submit", formData, authHeader())
            setSuccess("eKYC submitted. An administrator will review it.")
            setReload(reload + 1)
        }
        catch (err) {
            setError(getErrorMessage(err))
        }
        finally {
            setSending(false)
        }
    }

    const canSubmit = (status == "not submitted" || status == "rejected")

    // 0 = nothing sent, 2 = waiting for review, 3 = finished
    const steps = ["Provide information", "Upload documents", "Review & verification"]
    const done = (status == "verified") ? 3 : (status == "pending") ? 2 : 0


    return (
        <div>
            <Message success={success} error={error} />

            <div className="grid grid-cols-1 xl:grid-cols-[1fr_420px] gap-5 items-start">
                <div className="card">
                    <div className="card-band">Identity verification form</div>
                    <div className="p-5">
                        {
                            (canSubmit) ? (
                                <form onSubmit={(e) => {
                                    e.preventDefault()

                                    if (!sending && Validate()) {
                                        sendData()
                                    }

                                }}>
                                    {(status == "rejected") ? (<p className="rounded-xl bg-red-50 border border-red-200 text-danger font-medium p-3.5 mb-4">Your last submission was rejected. Please correct your details and submit again.</p>) : (<></>)}

                                    <h2 className="text-lg font-bold">Personal information</h2>
                                    <p className="text-[13px] text-muted mb-4">Enter your National ID number exactly as shown on the card.</p>
                                    <div>
                                        <label className="label">National ID number</label>
                                        <input className="input w-full" type="text" id="nidNumber" placeholder="Enter NID number (10, 13 or 17 digits)" value={formData.nidNumber} onChange={(e) => {
                                            setFormData({ ...formData, nidNumber: e.target.value })
                                        }}></input>
                                        <span className="error-text">{errorData.nidNumber}</span>
                                    </div>

                                    <h2 className="text-lg font-bold border-t border-line mt-5 pt-5">Supporting documents</h2>
                                    <p className="text-[13px] text-muted mb-4">Paste a link to a clear photo of each side of your NID and a selfie.</p>
                                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                                    <div>
                                        <label className="label">NID front side</label>
                                        <input className="input w-full" type="text" id="nidFrontUrl" placeholder="https://..." value={formData.nidFrontUrl} onChange={(e) => {
                                            setFormData({ ...formData, nidFrontUrl: e.target.value })
                                        }}></input>
                                        <span className="error-text">{errorData.nidFrontUrl}</span>
                                    </div>

                                    <div>
                                        <label className="label">NID back side</label>
                                        <input className="input w-full" type="text" id="nidBackUrl" placeholder="https://..." value={formData.nidBackUrl} onChange={(e) => {
                                            setFormData({ ...formData, nidBackUrl: e.target.value })
                                        }}></input>
                                        <span className="error-text">{errorData.nidBackUrl}</span>
                                    </div>

                                    <div>
                                        <label className="label">Selfie</label>
                                        <input className="input w-full" type="text" id="selfieUrl" placeholder="https://..." value={formData.selfieUrl} onChange={(e) => {
                                            setFormData({ ...formData, selfieUrl: e.target.value })
                                        }}></input>
                                        <span className="error-text">{errorData.selfieUrl}</span>
                                    </div>
                                    </div>

                                    <label className="flex items-center gap-2.5 mt-5">
                                        <input type="checkbox" id="consent" className="size-4.5 accent-primary" checked={formData.consent} onChange={(e) => {
                                            setFormData({ ...formData, consent: e.target.checked })
                                        }}></input>
                                        I confirm that this information is accurate and agree to identity verification.
                                    </label>
                                    <span className="error-text">{errorData.consent}</span>

                                    <input className="btn btn-primary mt-5" type="submit" disabled={sending} value={(sending) ? "Sending..." : "Submit for verification →"}></input>
                                </form>
                            ) : (status == "verified") ? (
                                <p className="rounded-xl bg-mint-soft border border-mint-line text-primary font-medium p-4">Your identity is verified. You can order and donate.</p>
                            ) : (status == "pending") ? (
                                <p className="rounded-xl bg-gold-tint border border-gold-line text-gold-text font-medium p-4">Your documents are waiting for review. You will get a notification with the result.</p>
                            ) : (<p className="text-muted">Loading...</p>)
                        }
                    </div>
                </div>

                <div className="flex flex-col gap-5">
                    <div className="card p-5">
                        <h2 className="text-lg font-bold mb-3">Verification status</h2>
                        <StatusBadge status={status} />
                        <ol className="my-3">
                            {
                                steps.map((s, index) => (
                                    <li key={s} className={(index < done) ? "flex items-center gap-3 py-2 text-[13px] font-semibold text-primary" : "flex items-center gap-3 py-2 text-[13px] text-muted"}>
                                        <span className={(index < done) ? "size-6 rounded-full bg-primary text-white text-[11px] flex items-center justify-center" : "size-6 rounded-full bg-gray-100 text-[11px] flex items-center justify-center"}>{index + 1}</span>
                                        {s}
                                    </li>
                                ))
                            }
                        </ol>
                        <p className="text-[13px] text-muted">Status updates will appear in Notifications.</p>
                    </div>

                    <div className="card p-5">
                        <h2 className="text-lg font-bold">Before you submit</h2>
                        <ul className="text-[13px] leading-8 my-2">
                            <li>✓ All four corners of the ID are visible.</li>
                            <li>✓ Text and photo are clear and readable.</li>
                            <li>✓ No glare, blur or cropped information.</li>
                            <li>✓ Your name and NID number match your ID.</li>
                        </ul>
                        <div className="rounded-[10px] bg-mint text-[13px] p-4">
                            <p className="font-bold text-primary">Your privacy matters</p>
                            <p>Your identity documents are for verification only.</p>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    )
}
