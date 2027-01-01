"use client"

import { useEffect, useState } from "react"
import axios from "axios"
import { API_URL, authHeader, getErrorMessage } from "@/lib/api"
import { Complaint } from "@/lib/types"
import StatusBadge from "@/components/StatusBadge"
import Message from "@/components/Message"
import StatCard from "@/components/StatCard"
import Tabs from "@/components/Tabs"
import InfoGrid from "@/components/InfoGrid"


// Next allowed status, same rules as the backend
const nextStatus: Record<string, string> = {
    "ASSIGNED": "IN_PROGRESS",
    "IN_PROGRESS": "RESOLVED",
    "RESOLVED": "CLOSED",
}

const buttonText: Record<string, string> = {
    "ASSIGNED": "Start working",
    "IN_PROGRESS": "Mark resolved",
    "RESOLVED": "Close complaint",
}


export default function AdminComplaintsPage() {

    let [complaints, setComplaints] = useState<Complaint[]>([])
    let [selected, setSelected] = useState<Complaint | null>(null)
    let [notes, setNotes] = useState<string>("")
    let [tab, setTab] = useState<string>("All")
    let [reload, setReload] = useState<number>(0)
    let [success, setSuccess] = useState<string>("")
    let [error, setError] = useState<string>("")

    useEffect(() => {
        async function loadData() {
            try {
                const res = await axios.get<{ data: Complaint[] }>(API_URL + "/complaints/admin/all", authHeader())
                setComplaints(res.data.data)
            }
            catch (err) {
                setError(getErrorMessage(err))
            }
        }

        loadData()
    }, [reload])

    async function openComplaint(id: number) {
        try {
            const res = await axios.get<{ data: Complaint }>(API_URL + "/complaints/admin/" + id, authHeader())
            setSelected(res.data.data)
            setNotes(res.data.data.resolutionNotes ?? "")
        }
        catch (err) {
            setError(getErrorMessage(err))
        }
    }

    async function assignToMe(id: number) {
        setSuccess("")
        setError("")

        try {
            await axios.patch(API_URL + "/complaints/admin/" + id + "/assign", {}, authHeader())
            setSuccess("Complaint #" + id + " assigned to you.")
            setReload(reload + 1)
            openComplaint(id)
        }
        catch (err) {
            setError(getErrorMessage(err))
        }
    }

    async function moveTo(id: number, status: string) {
        setSuccess("")
        setError("")

        if (status == "RESOLVED" && notes.trim().length < 3) {
            setError("Write resolution notes (at least 3 characters) before resolving.")
            return
        }

        const body = (notes.trim()) ? { status: status, resolutionNotes: notes.trim() } : { status: status }

        try {
            await axios.patch(API_URL + "/complaints/admin/" + id + "/status", body, authHeader())
            setSuccess("Complaint #" + id + " is now " + status + ".")
            setReload(reload + 1)
            openComplaint(id)
        }
        catch (err) {
            setError(getErrorMessage(err))
        }
    }

    const shown = complaints.filter((c) => (tab == "Open") ? c.status == "SUBMITTED"
        : (tab == "In progress") ? c.status == "ASSIGNED" || c.status == "IN_PROGRESS"
            : (tab == "Resolved") ? c.status == "RESOLVED" || c.status == "CLOSED" : true)


    return (
        <div>
            <Message success={success} error={error} />

            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-5 mb-6">
                <StatCard label="Open complaints" value={complaints.filter((c) => c.status == "SUBMITTED").length} color="gold" />
                <StatCard label="In progress" value={complaints.filter((c) => c.status == "ASSIGNED" || c.status == "IN_PROGRESS").length} />
                <StatCard label="Resolved" value={complaints.filter((c) => c.status == "RESOLVED" || c.status == "CLOSED").length} color="mint" />
                <StatCard label="All complaints" value={complaints.length} />
            </div>

            <div className="grid grid-cols-1 xl:grid-cols-[1fr_560px] gap-6 items-start">
                <div className="table-box">
                    <div className="flex flex-wrap items-center gap-3 px-6 py-4">
                        <h2 className="text-xl font-bold mr-auto">Complaints</h2>
                        <Tabs options={["All", "Open", "In progress", "Resolved"]} value={tab} onChange={setTab} />
                    </div>
                    <table className="table">
                        <thead>
                            <tr><th>ID</th><th>From</th><th>Subject</th><th>Type</th><th>Status</th><th>Sent</th></tr>
                        </thead>
                        <tbody>
                            {
                                shown.map((c) => (
                                    <tr key={c.complaintId} data-item={c.complaintId} data-item-open={c.complaintId} className={(c.complaintId == selected?.complaintId) ? "row-active cursor-pointer" : "cursor-pointer hover:bg-mint-soft"} onClick={() => openComplaint(c.complaintId)}>
                                        <td className="font-semibold">#C{c.complaintId}</td>
                                        <td className="whitespace-nowrap">{(c.submittedByMerchantId) ? "Merchant #" + c.submittedByMerchantId : "Customer #" + c.submittedByUserId}</td>
                                        <td><button className="text-left py-2 cursor-pointer">{c.subject}</button></td>
                                        <td className="text-muted">{c.category.replaceAll("_", " ").toLowerCase()}</td>
                                        <td><StatusBadge status={c.status} /></td>
                                        <td className="text-muted whitespace-nowrap">{new Date(c.createdAt).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}</td>
                                    </tr>
                                ))
                            }
                        </tbody>
                    </table>
                    {(shown.length == 0) ? (<p className="text-muted p-6">No complaints here.</p>) : (<></>)}
                </div>

                {
                    (selected == null) ? (
                        <div className="card p-6 text-muted">Click a complaint to read and answer it.</div>
                    ) : (
                        <div className="card p-6">
                            <div className="flex items-start justify-between mb-4">
                                <div>
                                    <h2 className="text-xl font-bold">#C{selected.complaintId} · {selected.subject}</h2>
                                    <p className="text-[13px] text-muted">{new Date(selected.createdAt).toLocaleString("en-GB")}</p>
                                </div>
                                <StatusBadge status={selected.status} />
                            </div>

                            <InfoGrid items={[
                                { label: "From", value: (selected.submittedByMerchantId) ? "Merchant #" + selected.submittedByMerchantId : "Customer #" + selected.submittedByUserId },
                                { label: "About", value: (selected.relatedEntityType) ? selected.relatedEntityType.toLowerCase() + " #" + selected.relatedEntityId : "General" },
                                { label: "Assigned admin", value: (selected.assignedAdminId) ? "#" + selected.assignedAdminId : "Nobody yet" },
                                { label: "Type", value: selected.category.replaceAll("_", " ").toLowerCase() },
                            ]} />

                            <p className="font-semibold mt-5 mb-2">Message</p>
                            <p className="bg-page rounded-xl p-4">{selected.description}</p>
                            {(selected.evidenceUrl) ? (<a href={selected.evidenceUrl} target="_blank" className="link inline-block mt-2">Open evidence</a>) : (<></>)}

                            {
                                (selected.resolutionNotes) ? (
                                    <div className="bg-mint rounded-xl p-4 mt-3">
                                        <p className="text-xs font-semibold text-primary">Admin</p>
                                        <p>{selected.resolutionNotes}</p>
                                    </div>
                                ) : (<></>)
                            }

                            {
                                (selected.status == "SUBMITTED") ? (
                                    <button className="btn btn-primary mt-5" onClick={() => assignToMe(selected.complaintId)}>Assign to me</button>
                                ) : (nextStatus[selected.status]) ? (
                                    <>
                                        <label className="label mt-5">Resolution notes</label>
                                        <textarea className="input w-full" rows={3} placeholder="Write what was done..." value={notes} onChange={(e) => setNotes(e.target.value)}></textarea>
                                        <button className="btn btn-primary mt-3" onClick={() => moveTo(selected.complaintId, nextStatus[selected.status])}>
                                            {buttonText[selected.status]}
                                        </button>
                                    </>
                                ) : (<></>)
                            }
                        </div>
                    )
                }
            </div>
        </div>
    )
}
