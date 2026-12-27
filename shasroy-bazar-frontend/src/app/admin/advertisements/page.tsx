"use client"

import { useEffect, useState } from "react"
import axios from "axios"
import { API_URL, authHeader, getErrorMessage } from "@/lib/api"
import { Advertisement } from "@/lib/types"
import StatusBadge from "@/components/StatusBadge"
import Message from "@/components/Message"
import StatCard from "@/components/StatCard"
import Tabs from "@/components/Tabs"
import InfoGrid from "@/components/InfoGrid"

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


export default function AdminAdvertisementsPage() {

    let [ads, setAds] = useState<Advertisement[]>([])
    let [revenue, setRevenue] = useState<Revenue[]>([])
    let [history, setHistory] = useState<{ adId: number, rows: Review[] } | null>(null)
    let [tab, setTab] = useState<string>("Pending")
    let [selectedId, setSelectedId] = useState<number>(0)
    let [reason, setReason] = useState<string>("")
    let [reload, setReload] = useState<number>(0)
    let [success, setSuccess] = useState<string>("")
    let [error, setError] = useState<string>("")

    useEffect(() => {
        async function loadData() {
            try {
                const a = await axios.get<Advertisement[]>(API_URL + "/advertisements", authHeader())
                setAds(a.data)

                const r = await axios.get<Revenue[]>(API_URL + "/advertising-revenue", authHeader())
                setRevenue(r.data)
            }
            catch (err) {
                setError(getErrorMessage(err))
            }
        }

        loadData()
    }, [reload])

    // action is "approve", "reject", "suspend" or "remove"; every review needs a reason
    async function review(ad: Advertisement, action: string) {
        if (reason.trim().length == 0) {
            setSuccess("")
            setError("A reason is required.")
            return
        }

        setSuccess("")
        setError("")

        try {
            await axios.patch(API_URL + "/advertisements/" + action + "-advertisement/" + ad.ad_id, { reason: reason.trim() }, authHeader())
            setReason("")
            setSuccess(ad.campaign_name + ": " + action + " done.")
            setReload(reload + 1)
        }
        catch (err) {
            setError(getErrorMessage(err))
        }
    }

    async function showHistory(adId: number) {
        try {
            const res = await axios.get<Review[]>(API_URL + "/advertisements/" + adId + "/review-history", authHeader())
            setHistory({ adId: adId, rows: res.data })
        }
        catch (err) {
            setError(getErrorMessage(err))
        }
    }

    const totalRevenue = revenue.reduce((sum, r) => sum + Number(r.amount), 0)

    const shown = ads.filter((a) => (tab == "Others") ? a.ad_status != "pending" && a.ad_status != "approved" : a.ad_status == tab.toLowerCase())
    const selected = shown.find((a) => a.ad_id == selectedId) ?? shown[0]


    return (
        <div>
            <Message success={success} error={error} />

            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-5 mb-6">
                <StatCard label="Waiting for approval" value={ads.filter((a) => a.ad_status == "pending").length} color="gold" />
                <StatCard label="Approved" value={ads.filter((a) => a.ad_status == "approved").length} color="mint" />
                <StatCard label="Ad revenue" value={"Tk " + totalRevenue.toFixed(2)} />
                <StatCard label="Rejected" value={ads.filter((a) => a.ad_status == "rejected").length} />
            </div>

            <div className="grid grid-cols-1 xl:grid-cols-[1fr_520px] gap-6 items-start mb-6">
                <div className="table-box">
                    <div className="flex flex-wrap items-center gap-3 px-6 py-4">
                        <h2 className="text-xl font-bold mr-auto">Advertisements</h2>
                        <Tabs options={["Pending", "Approved", "Others"]} value={tab} onChange={(t) => { setTab(t); setSelectedId(0) }} />
                    </div>
                    <table className="table">
                        <thead>
                            <tr><th>Ad</th><th>Organisation</th><th>Dates</th><th>Budget</th><th>Status</th></tr>
                        </thead>
                        <tbody>
                            {
                                shown.map((ad) => (
                                    <tr key={ad.ad_id} className={(ad.ad_id == selected?.ad_id) ? "row-active cursor-pointer" : "cursor-pointer hover:bg-mint-soft"} onClick={() => { setSelectedId(ad.ad_id); setHistory(null) }}>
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
                    {(shown.length == 0) ? (<p className="text-muted p-6">No advertisements here. A campaign is reviewed only after its budget is paid.</p>) : (<></>)}
                </div>

                {
                    (selected) ? (
                        <div className="card p-6">
                            <div className="flex items-center justify-between mb-4">
                                <h2 className="text-xl font-bold">Ad preview</h2>
                                <StatusBadge status={selected.ad_status} />
                            </div>

                            <div className="flex items-center justify-between rounded-2xl bg-mint border border-mint-line p-5 mb-4">
                                <div>
                                    <p className="text-xs font-semibold text-gold-text">SPONSORED</p>
                                    <p className="text-lg font-bold">{selected.campaign_name}</p>
                                    <p className="text-[13px] text-muted mb-2">{selected.organization?.org_name}</p>
                                    <a href={selected.content_url} target="_blank" className="inline-block rounded-lg bg-primary text-white text-xs font-semibold px-3.5 py-2">View banner</a>
                                </div>
                                <span className="size-20 rounded-full bg-gold-tint text-gold-text text-xl font-bold uppercase flex items-center justify-center">{selected.campaign_name.substring(0, 2)}</span>
                            </div>

                            <InfoGrid items={[
                                { label: "Start date", value: selected.start_date },
                                { label: "End date", value: selected.end_date },
                                { label: "Budget", value: "Tk " + selected.budget },
                                { label: "Last review note", value: selected.review_reason ?? "None" },
                            ]} />

                            <label className="label mt-5">Reason (needed for every review)</label>
                            <input className="input w-full" type="text" id="reason" placeholder="e.g. Image does not match the campaign" value={reason} onChange={(e) => setReason(e.target.value)}></input>

                            <div className="flex flex-wrap items-center gap-3 mt-5">
                                {(selected.ad_status == "pending") ? (<button className="btn btn-danger" onClick={() => review(selected, "reject")}>Reject</button>) : (<></>)}
                                {(selected.ad_status == "pending") ? (<button className="btn btn-primary" onClick={() => review(selected, "approve")}>Approve ad</button>) : (<></>)}
                                {(selected.ad_status == "approved") ? (<button className="btn btn-gold" onClick={() => review(selected, "suspend")}>Suspend</button>) : (<></>)}
                                {(selected.ad_status != "removed") ? (<button className="link-danger" onClick={() => review(selected, "remove")}>Remove</button>) : (<></>)}
                                <button className="link ml-auto" onClick={() => showHistory(selected.ad_id)}>History</button>
                            </div>

                            {
                                (history) ? (
                                    <div className="mt-4">
                                        <p className="font-semibold mb-1">Review history</p>
                                        {(history.rows.length == 0) ? (<p className="text-muted">Not reviewed yet.</p>) : (<></>)}
                                        {
                                            history.rows.map((h) => (
                                                <p key={h.review_id} className="text-[13px] border-b border-line last:border-0 py-2">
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
                                    <td>#{r.revenue_id}</td>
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
            </div>
        </div>
    )
}
