"use client"

import { useState } from "react"
import StatusBadge from "@/components/StatusBadge"
import ListState from "@/components/ListState"
import Pagination from "@/components/Pagination"
import useFetch from "@/hooks/useFetch"
import useDebounce from "@/hooks/useDebounce"

export type AdminAction = {
    actionId: number,
    adminName: string,
    action: string,
    targetType: string,
    targetId: number | null,
    targetName: string | null,
    previousStatus: string | null,
    newStatus: string | null,
    details: string | null,
    finished: boolean,
    createdAt: string,
}

export type ActionPage = {
    items: AdminAction[],
    pagination: { total: number, totalPages: number },
}

export type Filters = {
    q: string,
    type: string,
    from: string,
    to: string,
}

const noFilters: Filters = { q: "", type: "", from: "", to: "" }

// the kinds of things an administrator can change
const typeNames: Record<string, string> = {
    merchant: "Store",
    user: "Customer account",
    ekyc: "eKYC",
    product: "Product",
    organization: "Organisation",
    advertisement: "Advertisement",
    complaint: "Complaint",
    donation: "Donation",
    refund: "Refund",
    zone: "Service zone",
    limit: "Purchase limit",
    setting: "Platform rule",
}

// MERCHANT_APPROVED -> Merchant approved
function actionText(action: string): string {
    const text = action.replaceAll("_", " ").toLowerCase()
    return (text.charAt(0).toUpperCase() + text.slice(1)).replace("Ekyc", "eKYC")
}


// What administrators did, newest first. Nobody can change or delete a record.
export default function AdminActionLogPage() {

    let [filters, setFilters] = useState<Filters>(noFilters)
    let [page, setPage] = useState<number>(1)

    const word = useDebounce(filters.q).trim()
    const wrongDays = (filters.from != "" && filters.to != "" && filters.from > filters.to)

    // the backend searches and sends one page at a time
    const params: Record<string, string> = { page: String(page), limit: "10" }
    if (word) params.q = word
    if (filters.type) params.type = filters.type
    if (filters.from) params.from = filters.from
    if (filters.to) params.to = filters.to

    const list = useFetch<ActionPage>((wrongDays) ? null : "/administrator/action-log", params)
    const actions = (list.error) ? [] : list.data?.items ?? []
    const total = list.data?.pagination.total ?? 0
    const totalPages = list.data?.pagination.totalPages ?? 0
    const filtered = (word != "" || filters.type != "" || filters.from != "" || filters.to != "")

    // a new search starts on the first page
    function change(changes: Partial<Filters>) {
        setFilters({ ...filters, ...changes })
        setPage(1)
    }


    return (
        <div>
            <div className="card p-5 mb-6">
                <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                    <div>
                        <label className="label" htmlFor="q">Search</label>
                        <input className="input w-full" type="text" id="q" maxLength={100} placeholder="Admin, name, ID or reason" value={filters.q} onChange={(e) => change({ q: e.target.value })}></input>
                    </div>
                    <div>
                        <label className="label" htmlFor="type">About</label>
                        <select className="input w-full" id="type" value={filters.type} onChange={(e) => change({ type: e.target.value })}>
                            <option value="">Everything</option>
                            {Object.keys(typeNames).map((t) => (<option key={t} value={t}>{typeNames[t]}</option>))}
                        </select>
                    </div>
                    <div>
                        <label className="label" htmlFor="from">From</label>
                        <input className="input w-full" type="date" id="from" max="9999-12-31" value={filters.from} onChange={(e) => change({ from: e.target.value })}></input>
                    </div>
                    <div>
                        <label className="label" htmlFor="to">To</label>
                        <input className="input w-full" type="date" id="to" max="9999-12-31" value={filters.to} onChange={(e) => change({ to: e.target.value })}></input>
                    </div>
                </div>
                <span className="error-text" role="alert">{(wrongDays) ? "The first day must be before the last day" : ""}</span>
            </div>

            <div className="table-box">
                <div className="flex flex-wrap items-center gap-3 px-6 py-4">
                    <h2 className="text-xl font-bold mr-auto">Admin actions</h2>
                    {(filtered) ? (<button className="btn btn-white" onClick={() => change(noFilters)}>Clear filters</button>) : (<></>)}
                </div>

                <table className="table">
                    <thead>
                        <tr><th>When</th><th>Admin</th><th>Action</th><th>About</th><th>Change</th><th>Details</th></tr>
                    </thead>
                    <tbody>
                        {
                            actions.map((a) => (
                                <tr key={a.actionId}>
                                    <td className="whitespace-nowrap text-muted">{new Date(a.createdAt).toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" })}</td>
                                    <td className="whitespace-nowrap font-semibold">{a.adminName}</td>
                                    <td className="whitespace-nowrap">
                                        {actionText(a.action)}
                                        {(a.finished) ? (<></>) : (<span className="block text-xs text-danger">Not confirmed</span>)}
                                    </td>
                                    <td className="min-w-44 max-w-64 break-words">
                                        {(a.targetName) ? (<span className="block">{a.targetName}</span>) : (<></>)}
                                        <span className="block text-xs text-muted">{typeNames[a.targetType] ?? a.targetType}{(a.targetId) ? " #" + a.targetId : ""}</span>
                                    </td>
                                    <td className="whitespace-nowrap">
                                        {
                                            (a.previousStatus == a.newStatus) ? (<span className="text-muted">—</span>) : (
                                                <span className="flex items-center gap-2">
                                                    {(a.previousStatus) ? (<StatusBadge status={a.previousStatus} />) : (<></>)}
                                                    <span aria-label="to">→</span>
                                                    {(a.newStatus) ? (<StatusBadge status={a.newStatus} />) : (<span className="text-muted">{(a.finished) ? "deleted" : "unknown"}</span>)}
                                                </span>
                                            )
                                        }
                                    </td>
                                    <td className="min-w-56 max-w-96 break-words">{a.details ?? "—"}</td>
                                </tr>
                            ))
                        }
                    </tbody>
                </table>

                <ListState loading={list.loading} error={list.error} count={actions.length} emptyText={(filtered) ? "No actions match these filters." : "No admin has changed anything yet."} onRetry={list.reload} />
                <div className="flex flex-wrap items-center justify-between gap-3 px-6 py-4">
                    <p className="text-muted">Showing {actions.length} of {(wrongDays || list.error) ? 0 : total}</p>
                    <Pagination page={page} totalPages={(wrongDays || list.error) ? 0 : totalPages} onChange={setPage} />
                </div>
            </div>
        </div>
    )
}
