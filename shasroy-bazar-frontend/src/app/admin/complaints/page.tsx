"use client"

import { useState } from "react"
import axios from "axios"
import { API_URL, authHeader } from "@/lib/api"
import { Complaint } from "@/lib/types"
import StatusBadge from "@/components/StatusBadge"
import Message from "@/components/Message"
import StatCard from "@/components/StatCard"
import Tabs from "@/components/Tabs"
import InfoGrid from "@/components/InfoGrid"
import ListState from "@/components/ListState"
import { useToast } from "@/components/Toast"
import useFetch from "@/hooks/useFetch"
import useSend from "@/hooks/useSend"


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

    const showToast = useToast()
    const { sending, error, send, clearError } = useSend()

    const list = useFetch<{ data: Complaint[] }>("/complaints/admin/all")
    const complaints = list.data?.data ?? []

    let [selectedId, setSelectedId] = useState<number>(0)
    let [tab, setTab] = useState<string>("All")

    // the list has no evidence link and no notes, so the picked complaint is loaded on its own
    const detail = useFetch<{ data: Complaint }>((selectedId == 0) ? null : "/complaints/admin/" + selectedId)
    const selected = detail.data?.data

    // what the admin types, kept for each complaint until it is saved
    let [notes, setNotes] = useState<Record<number, string>>({})
    let [notesError, setNotesError] = useState<string>("")
    const note = (selected) ? notes[selected.complaintId] ?? selected.resolutionNotes ?? "" : ""

    function openComplaint(id: number) {
        setSelectedId(id)
        setNotesError("")
        clearError()
    }

    async function run(action: () => Promise<unknown>, message: string) {
        setNotesError("")

        const ok = await send(action)

        if (ok) {
            showToast(message)
        }

        // also after an error: another admin may have taken it already
        list.reload()
        detail.reload()
    }

    function assignToMe(id: number) {
        run(() => axios.patch(API_URL + "/complaints/admin/" + id + "/assign", {}, authHeader()), "Complaint #C" + id + " assigned to you.")
    }

    function moveTo(id: number, status: string) {
        const text = note.trim()

        if (status == "RESOLVED" && text.length == 0) {
            clearError()
            setNotesError("Write what was done before you resolve it. The customer can read it.")
            return
        }

        if (text.length > 0 && text.length < 3) {
            clearError()
            setNotesError("Notes must be at least 3 characters")
            return
        }

        const body = (text) ? { status: status, resolutionNotes: text } : { status: status }
        run(() => axios.patch(API_URL + "/complaints/admin/" + id + "/status", body, authHeader()), "Complaint #C" + id + " is now " + status.replaceAll("_", " ").toLowerCase() + ".")
    }

    // a number that is not loaded is shown as "...", because 0 would be wrong
    const countOf = (...statuses: string[]) => (list.data) ? complaints.filter((c) => statuses.includes(c.status)).length : "..."

    const shown = complaints.filter((c) => (tab == "Open") ? c.status == "SUBMITTED"
        : (tab == "In progress") ? c.status == "ASSIGNED" || c.status == "IN_PROGRESS"
            : (tab == "Resolved") ? c.status == "RESOLVED" || c.status == "CLOSED" : true)


    return (
        <div>
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-5 mb-6">
                <StatCard label="Open complaints" value={countOf("SUBMITTED")} color="gold" />
                <StatCard label="In progress" value={countOf("ASSIGNED", "IN_PROGRESS")} />
                <StatCard label="Resolved" value={countOf("RESOLVED", "CLOSED")} color="mint" />
                <StatCard label="All complaints" value={(list.data) ? complaints.length : "..."} />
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
                                    <tr key={c.complaintId} data-item={c.complaintId} data-item-open={c.complaintId} className={(c.complaintId == selectedId) ? "row-active cursor-pointer" : "cursor-pointer hover:bg-mint-soft"} onClick={() => openComplaint(c.complaintId)}>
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
                    <ListState loading={list.loading} error={list.error} count={shown.length} emptyText="No complaints here." onRetry={list.reload} />
                </div>

                {
                    (selectedId == 0) ? (
                        <div className="card p-6 text-muted">Click a complaint to read and answer it.</div>
                    ) : (selected == undefined) ? (
                        <div className="card"><ListState loading={detail.loading} error={detail.error} count={0} emptyText="" onRetry={detail.reload} /></div>
                    ) : (
                        <div className="card p-6">
                            <div className="flex items-start justify-between gap-3 mb-4">
                                <div className="min-w-0">
                                    <h2 className="text-xl font-bold break-words">#C{selected.complaintId} · {selected.subject}</h2>
                                    <p className="text-sm text-muted">{new Date(selected.createdAt).toLocaleString("en-GB")}</p>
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
                            <p className="bg-page rounded-xl p-4 break-words whitespace-pre-wrap">{selected.description}</p>
                            {(selected.evidenceUrl) ? (<a href={selected.evidenceUrl} target="_blank" rel="noopener noreferrer" className="link inline-block mt-2">Open evidence</a>) : (<></>)}

                            {
                                (selected.resolutionNotes) ? (
                                    <div className="bg-mint rounded-xl p-4 mt-3">
                                        <p className="text-xs font-semibold text-primary">Admin</p>
                                        <p className="break-words whitespace-pre-wrap">{selected.resolutionNotes}</p>
                                    </div>
                                ) : (<></>)
                            }

                            {
                                (selected.status == "SUBMITTED") ? (
                                    <button className="btn btn-primary mt-5" disabled={sending} onClick={() => assignToMe(selected.complaintId)}>{(sending) ? "Please wait..." : "Assign to me"}</button>
                                ) : (nextStatus[selected.status]) ? (
                                    <>
                                        <label className="label mt-5" htmlFor="resolution-notes">Resolution notes</label>
                                        <textarea id="resolution-notes" className="input w-full" rows={3} maxLength={2000} placeholder="Write what was done..." value={note} onChange={(e) => { setNotes({ ...notes, [selected.complaintId]: e.target.value }); setNotesError("") }}></textarea>
                                        <span className="error-text block" role="alert">{notesError}</span>
                                        <button className="btn btn-primary mt-3" disabled={sending} onClick={() => moveTo(selected.complaintId, nextStatus[selected.status])}>
                                            {(sending) ? "Please wait..." : buttonText[selected.status]}
                                        </button>
                                    </>
                                ) : (<></>)
                            }

                            <Message error={error} />
                        </div>
                    )
                }
            </div>
        </div>
    )
}
