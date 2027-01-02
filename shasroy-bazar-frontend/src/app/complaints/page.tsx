"use client"

import { useState } from "react"
import axios from "axios"
import { API_URL, authHeader } from "@/lib/api"
import { Complaint } from "@/lib/types"
import StatusBadge from "@/components/StatusBadge"
import Message from "@/components/Message"
import InfoGrid from "@/components/InfoGrid"
import ListState from "@/components/ListState"
import Modal from "@/components/Modal"
import SubmitButton from "@/components/SubmitButton"
import { useToast } from "@/components/Toast"
import useFetch from "@/hooks/useFetch"
import useSend from "@/hooks/useSend"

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

// the words the person reads in place of "ORDER"
const categoryNames: Record<string, string> = { ORDER: "Order", PRODUCT: "Product", PAYMENT: "Payment", MERCHANT: "Merchant", OTHER: "Other" }

const emptyForm: FormData = { category: "ORDER", subject: "", description: "", evidenceUrl: "", relatedEntityType: "", relatedEntityId: "" }


export default function ComplaintsPage() {

    const showToast = useToast()
    const { sending, error, send, clearError } = useSend()

    const list = useFetch<{ data: Complaint[] }>("/complaints/my-complaints")
    const complaints = list.data?.data ?? []

    // the list has no evidence link, so the opened complaint is loaded on its own
    let [selectedId, setSelectedId] = useState<number>(0)
    const detail = useFetch<{ data: Complaint }>((selectedId == 0) ? null : "/complaints/my-complaints/" + selectedId)
    const selected = detail.data?.data

    let [formData, setFormData] = useState<FormData>(emptyForm)
    let [errorData, setErrorData] = useState<ErrorData>({})

    const Validate = () => {

        const errorObj: ErrorData = {}

        if (formData.subject.trim().length < 3) {
            errorObj.subject = "Subject must be at least 3 characters"
        }

        if (formData.description.trim().length < 10) {
            errorObj.description = "Description must be at least 10 characters"
        }

        if (formData.evidenceUrl && !/^https?:\/\//i.test(formData.evidenceUrl.trim())) {
            errorObj.evidenceUrl = "Evidence must be a link starting with http:// or https://"
        }

        if (formData.relatedEntityType && !/^\d+$/.test(formData.relatedEntityId)) {
            errorObj.relatedEntityId = "Enter the id number of the related item"
        }

        setErrorData(errorObj)

        return Object.keys(errorObj).length === 0;
    }

    const sendData = async () => {
        clearError()

        // useSend stops a second click, which would create a second complaint
        if (!Validate()) {
            return
        }

        // optional fields are only sent when filled in
        const body: Record<string, string | number> = {
            category: formData.category,
            subject: formData.subject.trim(),
            description: formData.description.trim(),
        }
        if (formData.evidenceUrl) body.evidenceUrl = formData.evidenceUrl.trim()
        if (formData.relatedEntityType) {
            body.relatedEntityType = formData.relatedEntityType
            body.relatedEntityId = Number(formData.relatedEntityId)
        }

        const ok = await send(() => axios.post(API_URL + "/complaints", body, authHeader()))

        if (ok) {
            showToast("Complaint submitted. You will get a notification when its status changes.")
            setFormData(emptyForm)
            list.reload()
        }
    }


    return (
        <div>
            {
                (selectedId != 0) ? (
                    <Modal title={"Complaint #" + selectedId} subtitle={selected?.subject} onClose={() => setSelectedId(0)}>
                        {
                            (selected == undefined) ? (
                                <ListState loading={detail.loading} error={detail.error} count={0} emptyText="" onRetry={detail.reload} />
                            ) : (
                                <>
                                    <div className="my-4"><StatusBadge status={selected.status} /></div>

                                    <InfoGrid items={[
                                        { label: "Category", value: categoryNames[selected.category] ?? selected.category },
                                        { label: "About", value: (selected.relatedEntityType) ? (categoryNames[selected.relatedEntityType] ?? selected.relatedEntityType) + " #" + selected.relatedEntityId : "General" },
                                        { label: "Sent", value: new Date(selected.createdAt).toLocaleString("en-GB") },
                                        { label: "Last change", value: new Date(selected.updatedAt).toLocaleString("en-GB") },
                                    ]} />

                                    <p className="font-semibold mt-5 mb-2">Message</p>
                                    <p className="bg-page rounded-xl p-4 break-words whitespace-pre-wrap">{selected.description}</p>
                                    {(selected.evidenceUrl) ? (<a href={selected.evidenceUrl} target="_blank" rel="noopener noreferrer" className="link inline-block mt-2">Open evidence</a>) : (<></>)}

                                    {
                                        (selected.resolutionNotes) ? (
                                            <div className="bg-mint rounded-xl p-4 mt-3">
                                                <p className="text-xs font-semibold text-primary">Response</p>
                                                <p className="break-words whitespace-pre-wrap">{selected.resolutionNotes}</p>
                                            </div>
                                        ) : (<></>)
                                    }
                                </>
                            )
                        }

                        <div className="flex justify-end mt-6"><button className="btn btn-white" onClick={() => setSelectedId(0)}>Close</button></div>
                    </Modal>
                ) : (<></>)
            }

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                <form className="card p-5 sm:p-6 h-fit" onSubmit={(e) => { e.preventDefault(); sendData() }}>
                    <h2 className="text-xl font-bold mb-3">Submit a complaint</h2>

                    <Message error={error} />

                    <label className="label" htmlFor="category">Category</label>
                    <select id="category" className="input w-full" value={formData.category} onChange={(e) => setFormData({ ...formData, category: e.target.value })}>
                        <option value="ORDER">Order</option>
                        <option value="PRODUCT">Product</option>
                        <option value="PAYMENT">Payment</option>
                        <option value="MERCHANT">Merchant</option>
                        <option value="OTHER">Other</option>
                    </select>

                    <label className="label mt-3" htmlFor="subject">Subject</label>
                    <input id="subject" maxLength={200} className="input w-full" type="text" value={formData.subject} onChange={(e) => setFormData({ ...formData, subject: e.target.value })}></input>
                    <span className="error-text" role="alert">{errorData.subject}</span>

                    <label className="label mt-3" htmlFor="description">Description</label>
                    <textarea id="description" maxLength={5000} className="input w-full" rows={4} value={formData.description} onChange={(e) => setFormData({ ...formData, description: e.target.value })}></textarea>
                    <span className="error-text" role="alert">{errorData.description}</span>

                    <label className="label mt-3" htmlFor="evidenceUrl">Evidence link (optional)</label>
                    <input id="evidenceUrl" className="input w-full" type="text" placeholder="https://..." value={formData.evidenceUrl} onChange={(e) => setFormData({ ...formData, evidenceUrl: e.target.value })}></input>
                    <span className="error-text" role="alert">{errorData.evidenceUrl}</span>

                    <label className="label mt-3" htmlFor="relatedEntityType">Related to (optional)</label>
                    <div className="flex gap-2">
                        <select id="relatedEntityType" className="input" value={formData.relatedEntityType} onChange={(e) => setFormData({ ...formData, relatedEntityType: e.target.value })}>
                            <option value="">Nothing</option>
                            <option value="ORDER">Order</option>
                            <option value="PRODUCT">Product</option>
                            <option value="PAYMENT">Payment</option>
                            <option value="MERCHANT">Merchant</option>
                        </select>
                        <input aria-label="Id number of the related item" className="input w-full min-w-0" type="text" inputMode="numeric" placeholder="Id number" disabled={formData.relatedEntityType == ""} value={formData.relatedEntityId} onChange={(e) => setFormData({ ...formData, relatedEntityId: e.target.value })}></input>
                    </div>
                    <span className="error-text" role="alert">{errorData.relatedEntityId}</span>

                    <div className="mt-4"><SubmitButton text="Submit complaint" sending={sending} sendingText="Sending..." /></div>
                </form>

                <div className="lg:col-span-2">
                    <h2 className="text-xl font-bold mb-3">My complaints</h2>

                    <ListState loading={list.loading} error={list.error} count={complaints.length} emptyText="No complaints yet." onRetry={list.reload} />

                    {
                        complaints.map((c) => (
                            <button key={c.complaintId} data-item={c.complaintId} data-item-open={c.complaintId} className="w-full text-left card p-4 mb-3 cursor-pointer hover:border-primary" onClick={() => setSelectedId(c.complaintId)}>
                                <span className="flex justify-between items-start gap-3">
                                    <span className="font-bold min-w-0 break-words">#{c.complaintId} {c.subject}</span>
                                    <StatusBadge status={c.status} />
                                </span>
                                <span className="block text-sm text-muted">{categoryNames[c.category] ?? c.category} · {new Date(c.createdAt).toLocaleString("en-GB")}</span>
                            </button>
                        ))
                    }
                </div>
            </div>
        </div>
    )
}
