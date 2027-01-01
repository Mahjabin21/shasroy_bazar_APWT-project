"use client"
import { useEffect, useState } from "react"
import axios from "axios"
import { API_URL, authHeader, getErrorMessage } from "@/lib/api"
import { Complaint } from "@/lib/types"
import StatusBadge from "@/components/StatusBadge"
import Message from "@/components/Message"

export type FormData = {
    category: string,
    subject: string,
    description: string,
    evidenceUrl: string,
    relatedEntityType: string,
    relatedEntityId: string,
}

export type ErrorData =
    {
        subject?: string,
        description?: string,
        evidenceUrl?: string,
        relatedEntityId?: string,
    }

const emptyForm: FormData = { category: "ORDER", subject: "", description: "", evidenceUrl: "", relatedEntityType: "", relatedEntityId: "" }


export default function ComplaintsPage() {

    let [complaints, setComplaints] = useState<Complaint[]>([])
    let [selected, setSelected] = useState<Complaint | null>(null)
    let [reload, setReload] = useState<number>(0)

    let [formData, setFormData] = useState<FormData>(emptyForm)
    let [errorData, setErrorData] = useState<ErrorData>({})
    let [success, setSuccess] = useState<string>("")
    let [error, setError] = useState<string>("")
    let [sending, setSending] = useState<boolean>(false)

    useEffect(() => {
        async function loadData() {
            try {
                const res = await axios.get<{ data: Complaint[] }>(API_URL + "/complaints/my-complaints", authHeader())
                setComplaints(res.data.data)
            }
            catch (err) {
                setError(getErrorMessage(err))
            }
        }

        loadData()
    }, [reload])

    const Validate = () => {

        const errorObj: ErrorData = {}

        if (formData.subject.trim().length < 3) {
            errorObj.subject = "Subject must be at least 3 characters"
        }

        if (formData.description.trim().length < 10) {
            errorObj.description = "Description must be at least 10 characters"
        }

        if (formData.evidenceUrl && !formData.evidenceUrl.startsWith("http")) {
            errorObj.evidenceUrl = "Evidence must be a link starting with http:// or https://"
        }

        if (formData.relatedEntityType && !/^\d+$/.test(formData.relatedEntityId)) {
            errorObj.relatedEntityId = "Enter the id number of the related item"
        }

        setErrorData(errorObj)

        return Object.keys(errorObj).length === 0;
    }

    const sendData = async () => {
        setSuccess("")
        setError("")

        // optional fields are only sent when filled in
        const body: Record<string, string | number> = {
            category: formData.category,
            subject: formData.subject.trim(),
            description: formData.description.trim(),
        }
        if (formData.evidenceUrl) body.evidenceUrl = formData.evidenceUrl
        if (formData.relatedEntityType) {
            body.relatedEntityType = formData.relatedEntityType
            body.relatedEntityId = Number(formData.relatedEntityId)
        }

        setSending(true)

        try {
            await axios.post(API_URL + "/complaints", body, authHeader())
            setSuccess("Complaint submitted. You will get a notification when its status changes.")
            setFormData(emptyForm)
            setReload(reload + 1)
        }
        catch (err) {
            setError(getErrorMessage(err))
        }
        finally {
            setSending(false)
        }
    }

    async function openComplaint(id: number) {
        try {
            const res = await axios.get<{ data: Complaint }>(API_URL + "/complaints/my-complaints/" + id, authHeader())
            setSelected(res.data.data)
        }
        catch (err) {
            setError(getErrorMessage(err))
        }
    }


    return (
        <div>

            <Message success={success} error={error} />

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                <form className="card p-6 h-fit" onSubmit={(e) => {
                    e.preventDefault()

                    // a second click while sending would create a second complaint
                    if (!sending && Validate()) {
                        sendData()
                    }

                }}>
                    <h2 className="text-xl font-bold mb-3">Submit a complaint</h2>

                    <label className="label">Category</label>
                    <select className="input w-full" value={formData.category} onChange={(e) => setFormData({ ...formData, category: e.target.value })}>
                        <option value="ORDER">Order</option>
                        <option value="PRODUCT">Product</option>
                        <option value="PAYMENT">Payment</option>
                        <option value="MERCHANT">Merchant</option>
                        <option value="OTHER">Other</option>
                    </select>

                    <label className="label mt-3">Subject</label>
                    <input className="input w-full" type="text" value={formData.subject} onChange={(e) => setFormData({ ...formData, subject: e.target.value })}></input>
                    <span className="error-text">
                        {(errorData.subject) ? (<p>{errorData.subject}</p>) : (<p></p>)}
                    </span>

                    <label className="label mt-3">Description</label>
                    <textarea className="input w-full" rows={4} value={formData.description} onChange={(e) => setFormData({ ...formData, description: e.target.value })}></textarea>
                    <span className="error-text">
                        {(errorData.description) ? (<p>{errorData.description}</p>) : (<p></p>)}
                    </span>

                    <label className="label mt-3">Evidence link (optional)</label>
                    <input className="input w-full" type="text" placeholder="https://..." value={formData.evidenceUrl} onChange={(e) => setFormData({ ...formData, evidenceUrl: e.target.value })}></input>
                    <span className="error-text">
                        {(errorData.evidenceUrl) ? (<p>{errorData.evidenceUrl}</p>) : (<p></p>)}
                    </span>

                    <label className="label mt-3">Related to (optional)</label>
                    <div className="flex gap-2">
                        <select className="input" value={formData.relatedEntityType} onChange={(e) => setFormData({ ...formData, relatedEntityType: e.target.value })}>
                            <option value="">Nothing</option>
                            <option value="ORDER">Order</option>
                            <option value="PRODUCT">Product</option>
                            <option value="PAYMENT">Payment</option>
                            <option value="MERCHANT">Merchant</option>
                        </select>
                        <input className="input w-full" type="text" placeholder="Id number" disabled={formData.relatedEntityType == ""} value={formData.relatedEntityId} onChange={(e) => setFormData({ ...formData, relatedEntityId: e.target.value })}></input>
                    </div>
                    <span className="error-text">
                        {(errorData.relatedEntityId) ? (<p>{errorData.relatedEntityId}</p>) : (<p></p>)}
                    </span>

                    <input className="btn btn-primary mt-4" type="submit" disabled={sending} value={(sending) ? "Sending..." : "Submit complaint"}></input>
                </form>

                <div className="lg:col-span-2">
                    <h2 className="text-xl font-bold mb-3">My complaints</h2>

                    {
                        (selected) ? (
                            <div className="card p-5 mb-4">
                                <div className="flex justify-between items-center">
                                    <p className="font-bold text-lg">#{selected.complaintId} {selected.subject}</p>
                                    <button className="text-sm text-muted hover:underline" onClick={() => setSelected(null)}>Close</button>
                                </div>
                                <StatusBadge status={selected.status} />
                                <p className="mt-2">{selected.description}</p>
                                {(selected.relatedEntityType) ? (<p className="text-sm text-muted">Related {selected.relatedEntityType.toLowerCase()} #{selected.relatedEntityId}</p>) : (<></>)}
                                {(selected.evidenceUrl) ? (<a href={selected.evidenceUrl} target="_blank" rel="noopener noreferrer" className="link">Evidence</a>) : (<></>)}
                                {(selected.resolutionNotes) ? (<p className="mt-2 bg-mint rounded">Response: {selected.resolutionNotes}</p>) : (<></>)}
                            </div>
                        ) : (<></>)
                    }

                    {
                        (complaints.length == 0) ? (<p className="text-muted">No complaints yet.</p>) : (
                            complaints.map((c) => (
                                <button key={c.complaintId} data-item={c.complaintId} data-item-open={c.complaintId} className="w-full text-left card p-4 mb-3 hover:border-primary" onClick={() => openComplaint(c.complaintId)}>
                                    <div className="flex justify-between items-center">
                                        <p className="font-bold">#{c.complaintId} {c.subject}</p>
                                        <StatusBadge status={c.status} />
                                    </div>
                                    <p className="text-sm text-muted">{c.category} · {new Date(c.createdAt).toLocaleString()}</p>
                                </button>
                            ))
                        )
                    }
                </div>
            </div>
        </div>
    )
}
