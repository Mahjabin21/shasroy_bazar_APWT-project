"use client"

import { useState } from "react"
import axios from "axios"
import dynamic from "next/dynamic"
import { API_URL, authHeader } from "@/lib/api"
import { Advertisement } from "@/lib/types"
import StatusBadge from "@/components/StatusBadge"
import Message from "@/components/Message"
import StatCard from "@/components/StatCard"
import Tabs from "@/components/Tabs"
import InfoGrid from "@/components/InfoGrid"
import ListState from "@/components/ListState"
import ConfirmModal from "@/components/ConfirmModal"
import { useToast } from "@/components/Toast"
import useFetch from "@/hooks/useFetch"
import useSend from "@/hooks/useSend"

// windows: their code is loaded when one is opened
const EditAdvertisement = dynamic(() => import("./EditAdvertisement"))
const RevenueDetails = dynamic(() => import("./RevenueDetails"))

export type Review = {
    review_id: number,
    previous_status: string,
    new_status: string,
    reason: string,
    reviewed_at: string,
    reviewedByAdmin: { fullName: string } | null,
}

export type Revenue = {
    revenue_id: number,
    amount: string,
    payment_ref: string,
    period_start: string,
    period_end: string,
    recorded_at: string,
    advertisement: { ad_id: number, campaign_name: string } | null,
}


type Decision = {
    action: string,     // the word in the backend address
    title: string,
    text: string,
    done: string,
    tab: string,        // where the advertisement is after it
}

// Every review needs a reason
const decisions: Record<string, Decision> = {
    approve: { action: "approve", title: "Approve", text: "The organisation sees your note.", done: "approved", tab: "Approved" },
    reject: { action: "reject", title: "Reject", text: "The organisation sees your reason. This cannot be undone.", done: "rejected", tab: "Others" },
    suspend: { action: "suspend", title: "Suspend", text: "The organisation sees your reason. This cannot be undone.", done: "suspended", tab: "Others" },
    remove: { action: "remove", title: "Remove", text: "The organisation sees your reason. This cannot be undone.", done: "removed", tab: "Others" },
}


export default function AdminAdvertisementsPage() {

    const showToast = useToast()
    const { sending, error, send, clearError } = useSend()

    const list = useFetch<Advertisement[]>("/advertisements")
    const ads = list.data ?? []

    const revenueList = useFetch<Revenue[]>("/advertising-revenue")
    const revenue = revenueList.data ?? []

    let [tab, setTab] = useState<string>("Pending")
    let [selectedId, setSelectedId] = useState<number>(0)
    let [decision, setDecision] = useState<Decision | null>(null)

    // the advertisement whose review history is open
    let [historyId, setHistoryId] = useState<number>(0)
    const history = useFetch<Review[]>((historyId == 0) ? null : "/advertisements/" + historyId + "/review-history")

    // the advertisement in the "edit" window and the record in the "revenue" window
    let [editing, setEditing] = useState<Advertisement | null>(null)
    let [revenueId, setRevenueId] = useState<number>(0)

    function openAd(id: number) {
        setSelectedId(id)
        setHistoryId(0)
        clearError()
    }

    async function review(ad: Advertisement, chosen: Decision, reason: string) {
        setSelectedId(ad.ad_id)

        const ok = await send(() => axios.patch(API_URL + "/advertisements/" + chosen.action + "-advertisement/" + ad.ad_id, { reason: reason }, authHeader()))

        if (ok) {
            setDecision(null)
            setHistoryId(0)
            setTab(chosen.tab)
            showToast(ad.campaign_name + " " + chosen.done + ".")
        }

        // also after an error: another admin may have decided already
        list.reload()
    }

    const totalRevenue = revenue.reduce((sum, r) => sum + Number(r.amount), 0)

    // a number that is not loaded is shown as "...", because 0 would be wrong
    const countOf = (status: string) => (list.data) ? ads.filter((a) => a.ad_status == status).length : "..."

    const shown = ads.filter((a) => (tab == "Others") ? a.ad_status != "pending" && a.ad_status != "approved" : a.ad_status == tab.toLowerCase())

    // nothing picked yet: show the first one. A picked advertisement that moved to another tab is not
    // replaced, so a second click never decides about the next one
    const selected = (selectedId == 0) ? shown[0] : shown.find((a) => a.ad_id == selectedId)


    return (
        <div>
            {
                (selected && decision) ? (
                    <ConfirmModal title={decision.title + " " + selected.campaign_name + "?"} text={decision.text}
                        confirmText={decision.title + " ad"} askReason good={decision.action == "approve"} sending={sending} error={error}
                        onConfirm={(reason) => review(selected, decision, reason)}
                        onClose={() => { setDecision(null); clearError() }} />
                ) : (<></>)
            }

            {(editing) ? (<EditAdvertisement ad={editing} onClose={() => { setEditing(null); list.reload(); revenueList.reload() }} />) : (<></>)}
            {(revenueId != 0) ? (<RevenueDetails id={revenueId} onClose={() => setRevenueId(0)} />) : (<></>)}

            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-5 mb-6">
                <StatCard label="Waiting for approval" value={countOf("pending")} color="gold" />
                <StatCard label="Approved" value={countOf("approved")} color="mint" />
                <StatCard label="Ad revenue" value={(revenueList.data) ? "Tk " + totalRevenue.toFixed(2) : "..."} />
                <StatCard label="Rejected" value={countOf("rejected")} />
            </div>

            {/* outside the card, so it stays when the advertisement moved to another tab */}
            <Message error={(decision) ? "" : error} />

            <div className="grid grid-cols-1 xl:grid-cols-[1fr_520px] gap-6 items-start mb-6">
                <div className="table-box">
                    <div className="flex flex-wrap items-center gap-3 px-6 py-4">
                        <h2 className="text-xl font-bold mr-auto">Advertisements</h2>
                        <Tabs options={["Pending", "Approved", "Others"]} value={tab} onChange={(t) => { setTab(t); openAd(0) }} />
                    </div>
                    <table className="table">
                        <thead>
                            <tr><th>Ad</th><th>Organisation</th><th>Dates</th><th>Budget</th><th>Status</th></tr>
                        </thead>
                        <tbody>
                            {
                                shown.map((ad) => (
                                    <tr key={ad.ad_id} className={(ad.ad_id == selected?.ad_id) ? "row-active cursor-pointer" : "cursor-pointer hover:bg-mint-soft"} onClick={() => openAd(ad.ad_id)}>
                                        <td><button className="font-semibold text-left py-2 cursor-pointer">{ad.campaign_name}</button></td>
                                        <td className="text-muted">{ad.organization?.org_name}</td>
                                        <td className="text-muted whitespace-nowrap">{ad.start_date} to {ad.end_date}</td>
                                        <td className="font-semibold whitespace-nowrap">Tk {ad.budget}</td>
                                        <td><StatusBadge status={ad.ad_status} /></td>
                                    </tr>
                                ))
                            }
                        </tbody>
                    </table>
                    <ListState loading={list.loading} error={list.error} count={shown.length} emptyText="No advertisements here. A campaign is reviewed only after its budget is paid." onRetry={list.reload} />
                </div>

                {
                    (selected) ? (
                        <div className="card p-6">
                            <div className="flex items-center justify-between mb-4">
                                <h2 className="text-xl font-bold">Ad preview</h2>
                                <StatusBadge status={selected.ad_status} />
                            </div>

                            <div className="flex items-center justify-between gap-3 rounded-2xl bg-mint border border-mint-line p-5 mb-4">
                                <div className="min-w-0">
                                    <p className="text-xs font-semibold text-gold-text">SPONSORED</p>
                                    <p className="text-lg font-bold break-words">{selected.campaign_name}</p>
                                    <p className="text-sm text-muted mb-2 break-words">{selected.organization?.org_name}</p>
                                    <a href={selected.content_url} target="_blank" rel="noopener noreferrer" className="inline-block rounded-lg bg-primary text-white text-xs font-semibold px-3.5 py-2">View banner</a>
                                </div>
                                <span className="size-20 shrink-0 rounded-full bg-gold-tint text-gold-text text-xl font-bold uppercase flex items-center justify-center">{selected.campaign_name.substring(0, 2)}</span>
                            </div>

                            <InfoGrid items={[
                                { label: "Start date", value: selected.start_date },
                                { label: "End date", value: selected.end_date },
                                { label: "Budget", value: "Tk " + selected.budget },
                                { label: "Last review note", value: selected.review_reason ?? "None" },
                            ]} />

                            <div className="flex flex-wrap items-center gap-3 mt-5">
                                {(selected.ad_status == "pending") ? (<button className="btn btn-danger" onClick={() => { clearError(); setDecision(decisions.reject) }}>Reject</button>) : (<></>)}
                                {(selected.ad_status == "pending") ? (<button className="btn btn-primary" onClick={() => { clearError(); setDecision(decisions.approve) }}>Approve ad</button>) : (<></>)}
                                {(selected.ad_status == "approved") ? (<button className="btn btn-gold" onClick={() => { clearError(); setDecision(decisions.suspend) }}>Suspend</button>) : (<></>)}
                                {(selected.ad_status != "removed") ? (<button className="link-danger" onClick={() => { clearError(); setDecision(decisions.remove) }}>Remove</button>) : (<></>)}
                                {(selected.ad_status != "removed") ? (<button className="link ml-auto" onClick={() => { setSelectedId(selected.ad_id); setEditing(selected) }}>Edit</button>) : (<></>)}
                                <button className={(selected.ad_status == "removed") ? "link ml-auto" : "link"} onClick={() => setHistoryId((historyId == selected.ad_id) ? 0 : selected.ad_id)}>{(historyId == selected.ad_id) ? "Hide history" : "History"}</button>
                            </div>

                            {
                                (historyId == selected.ad_id) ? (
                                    <div className="mt-4">
                                        <p className="font-semibold mb-1">Review history</p>
                                        <ListState loading={history.loading} error={history.error} count={history.data?.length ?? 0} emptyText="Not reviewed yet." onRetry={history.reload} />
                                        {
                                            (history.data ?? []).map((h) => (
                                                <p key={h.review_id} className="text-sm border-b border-line last:border-0 py-2 break-words">
                                                    {new Date(h.reviewed_at).toLocaleString()}: {h.previous_status} → <b>{h.new_status}</b> by {h.reviewedByAdmin?.fullName ?? "admin"} ({h.reason})
                                                </p>
                                            ))
                                        }
                                    </div>
                                ) : (<></>)
                            }
                        </div>
                    ) : (<></>)
                }
            </div>

            <div className="table-box">
                <h2 className="text-xl font-bold px-6 py-5">Advertising revenue</h2>
                <table className="table">
                    <thead>
                        <tr><th>Record</th><th>Campaign</th><th>Amount</th><th>Period</th><th>Payment ref</th><th>Recorded</th></tr>
                    </thead>
                    <tbody>
                        {
                            revenue.map((r) => (
                                <tr key={r.revenue_id}>
                                    <td><button className="link py-2" aria-label={"Open revenue record " + r.revenue_id} onClick={() => setRevenueId(r.revenue_id)}>#{r.revenue_id}</button></td>
                                    <td className="font-semibold">{r.advertisement?.campaign_name ?? "-"}</td>
                                    <td>Tk {r.amount}</td>
                                    <td className="text-muted">{r.period_start} to {r.period_end}</td>
                                    <td className="text-xs text-muted">{r.payment_ref}</td>
                                    <td className="text-muted">{new Date(r.recorded_at).toLocaleString()}</td>
                                </tr>
                            ))
                        }
                    </tbody>
                </table>
                <ListState loading={revenueList.loading} error={revenueList.error} count={revenue.length} emptyText="No advertisement was paid yet." onRetry={revenueList.reload} />
            </div>
        </div>
    )
}
