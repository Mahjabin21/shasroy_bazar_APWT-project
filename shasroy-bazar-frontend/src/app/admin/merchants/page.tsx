"use client"

import { useEffect, useState } from "react"
import axios from "axios"
import { API_URL, authHeader, getErrorMessage } from "@/lib/api"
import { Merchant, MerchantDocument, Zone } from "@/lib/types"
import StatusBadge from "@/components/StatusBadge"
import Message from "@/components/Message"
import Tabs from "@/components/Tabs"
import InfoGrid from "@/components/InfoGrid"
import Icon from "@/components/Icon"

export type MerchantZoneInfo = {
    zoneId: number,
    zoneName: string,
    zoneStatus: string,
}



// which tab a merchant belongs to
function tabOf(status: string): string {
    return (status == "pending") ? "Pending" : (status == "approved") ? "Approved" : (status == "rejected") ? "Rejected" : "Blocked"
}


export default function AdminMerchantsPage() {

    let [merchants, setMerchants] = useState<Merchant[]>([])
    let [zones, setZones] = useState<Zone[]>([])
    let [tab, setTab] = useState<string>("Pending")
    let [reason, setReason] = useState<string>("")
    let [reload, setReload] = useState<number>(0)

    // details panel for one merchant
    let [selected, setSelected] = useState<Merchant | null>(null)
    let [documents, setDocuments] = useState<MerchantDocument[]>([])
    let [merchantZones, setMerchantZones] = useState<MerchantZoneInfo[]>([])
    let [zoneToAdd, setZoneToAdd] = useState<number>(0)

    let [success, setSuccess] = useState<string>("")
    let [error, setError] = useState<string>("")

    useEffect(() => {
        async function loadData() {
            try {
                const all = await axios.get<{ merchants: Merchant[] }>(API_URL + "/administrator/merchants", authHeader())

                // only the pending list includes the trade licence number
                const p = await axios.get<{ merchants: Merchant[] }>(API_URL + "/administrator/merchants/pending", authHeader())
                setMerchants([...p.data.merchants, ...all.data.merchants.filter((m) => m.status != "pending")])

                const z = await axios.get<Zone[]>(API_URL + "/service-zones", authHeader())
                setZones(z.data)
            }
            catch (err) {
                setError(getErrorMessage(err))
            }
        }

        loadData()
    }, [reload])

    async function openMerchant(m: Merchant) {
        setSelected(m)

        try {
            const docs = await axios.get<{ documents: MerchantDocument[] }>(API_URL + "/administrator/merchants/" + m.merchantId + "/documents", authHeader())
            setDocuments(docs.data.documents)

            const mz = await axios.get<{ zones: MerchantZoneInfo[] }>(API_URL + "/merchant-zones/merchant/" + m.merchantId, authHeader())
            setMerchantZones(mz.data.zones)
        }
        catch (err) {
            setError(getErrorMessage(err))
        }
    }

    // runs a request, shows the result and reloads everything
    async function run(action: () => Promise<unknown>, message: string) {
        setSuccess("")
        setError("")

        try {
            await action()
            setSuccess(message)
            setReason("")
            setReload(reload + 1)

            // show the merchant again with its new status
            if (selected) {
                const all = await axios.get<{ merchants: Merchant[] }>(API_URL + "/administrator/merchants", authHeader())
                const fresh = all.data.merchants.find((m) => m.merchantId == selected?.merchantId)

                if (fresh) {
                    setTab(tabOf(fresh.status))
                    openMerchant(fresh)
                }
            }
        }
        catch (err) {
            setError(getErrorMessage(err))
        }
    }

    // reject, suspend and deactivate need a reason
    function decide(action: string, done: string) {
        if (selected == null) {
            return
        }
        if (reason.trim().length == 0) {
            setSuccess("")
            setError("A reason is required.")
            return
        }
        run(() => axios.patch(API_URL + "/administrator/merchants/" + selected?.merchantId + "/" + action, { reason: reason.trim() }, authHeader()), selected.businessName + " " + done + ".")
    }

    const shown = merchants.filter((m) => tabOf(m.status) == tab)


    return (
        <div>
            <Message success={success} error={error} />

            <div className="grid grid-cols-1 xl:grid-cols-[1fr_600px] gap-6 items-start">
                <div className="table-box">
                    <div className="flex flex-wrap items-center gap-3 px-6 py-4">
                        <h2 className="text-xl font-bold mr-auto">{tab} merchants ({shown.length})</h2>
                        <Tabs options={["Pending", "Approved", "Rejected", "Blocked"]} value={tab} onChange={(t) => { setTab(t); setSelected(null) }} />
                    </div>
                    <table className="table">
                        <thead>
                            <tr><th>Store</th><th>Owner</th><th>Mobile</th><th>Status</th></tr>
                        </thead>
                        <tbody>
                            {
                                shown.map((m) => (
                                    <tr key={m.merchantId} className={(m.merchantId == selected?.merchantId) ? "row-active cursor-pointer" : "cursor-pointer hover:bg-mint-soft"} onClick={() => openMerchant(m)}>
                                        <td><button className="font-semibold text-left py-2 cursor-pointer">{m.businessName}</button></td>
                                        <td className="text-muted">{m.contactPerson}</td>
                                        <td className="text-muted">{m.contactPhone}</td>
                                        <td><StatusBadge status={m.status} /></td>
                                    </tr>
                                ))
                            }
                        </tbody>
                    </table>
                    {(shown.length == 0) ? (<p className="text-muted p-6">No merchants here.</p>) : (<></>)}
                </div>

                {
                    (selected == null) ? (
                        <div className="card p-6 text-muted">Click a store to see its details and documents.</div>
                    ) : (
                        <div className="card p-6">
                            <div className="flex items-start justify-between mb-4">
                                <div>
                                    <h2 className="text-[22px] font-bold">{selected.businessName}</h2>
                                    <p className="text-[13px] text-muted">Merchant ID #{selected.merchantId}</p>
                                </div>
                                <StatusBadge status={selected.status} />
                            </div>

                            <InfoGrid items={[
                                { label: "Owner", value: selected.contactPerson },
                                { label: "Mobile", value: selected.contactPhone },
                                { label: "Business type", value: selected.businessCategory },
                                { label: "Account", value: (selected.userId) ? "User #" + selected.userId : "Not given" },
                                { label: "Last review", value: (selected.reviewReason) ? selected.reviewReason : (selected.reviewedAt) ? new Date(selected.reviewedAt).toLocaleDateString("en-GB") : "Not reviewed yet" },
                                ...((selected.status == "pending") ? [{ label: "Trade licence", value: selected.tradeLicenseRef }] : []),
                            ]} />

                            <p className="font-semibold mt-5 mb-3">Documents ({documents.length})</p>
                            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                                {
                                    documents.map((d) => (
                                        <a key={d.documentId} href={d.documentUrl} target="_blank" className="flex flex-col items-center text-center gap-1 rounded-xl bg-mint-soft border border-mint-line text-primary p-4 hover:border-primary">
                                            <Icon name="file" />
                                            <span className="text-[13px] font-semibold capitalize">{d.documentType.replaceAll("_", " ").toLowerCase()}</span>
                                            <span className="text-xs">View file</span>
                                        </a>
                                    ))
                                }
                            </div>

                            <p className="font-semibold mt-5 mb-1">Service zones</p>
                            {(merchantZones.length == 0) ? (<p className="text-muted">No zones yet. The merchant cannot list products until a zone is assigned.</p>) : (<></>)}
                            {
                                merchantZones.map((z) => (
                                    <div key={z.zoneId} className="flex items-center border-b border-line py-2.5">
                                        <span>{z.zoneName}</span>
                                        <button className="link-danger ml-auto" onClick={() => run(
                                            () => axios.delete(API_URL + "/merchant-zones/" + selected.merchantId + "/" + z.zoneId, authHeader()),
                                            "Zone removed."
                                        )}>Remove</button>
                                    </div>
                                ))
                            }
                            <div className="flex gap-2 mt-3">
                                <select className="input flex-1 min-w-0" aria-label="Zone to assign" value={zoneToAdd} onChange={(e) => setZoneToAdd(Number(e.target.value))}>
                                    <option value={0}>-- assign a zone --</option>
                                    {
                                        zones.map((z) => (
                                            <option key={z.zoneId} value={z.zoneId}>{z.zoneName} ({z.zoneStatus})</option>
                                        ))
                                    }
                                </select>
                                <button className="btn btn-mint" onClick={() => {
                                    if (zoneToAdd == 0) {
                                        setError("Choose a zone to assign.")
                                        return
                                    }
                                    run(() => axios.post(API_URL + "/merchant-zones/assign", { merchantId: selected.merchantId, zoneId: zoneToAdd }, authHeader()), "Zone assigned.")
                                }}>Assign</button>
                            </div>

                            {
                                (selected.status == "pending" || selected.status == "approved") ? (
                                    <>
                                        <label className="label mt-5">Reason (needed to reject, block or close)</label>
                                        <input className="input w-full" type="text" id="reason" placeholder="e.g. Trade licence number is not valid" value={reason} onChange={(e) => setReason(e.target.value)}></input>
                                    </>
                                ) : (<></>)
                            }

                            <div className="flex flex-wrap gap-3 mt-5">
                                {
                                    (selected.status == "pending") ? (
                                        <>
                                            <button className="btn btn-danger" onClick={() => decide("reject", "rejected")}>Reject</button>
                                            <button className="btn btn-primary" onClick={() => run(
                                                () => axios.patch(API_URL + "/administrator/merchants/" + selected.merchantId + "/approve", {}, authHeader()),
                                                selected.businessName + " approved."
                                            )}>Approve merchant</button>
                                        </>
                                    ) : (selected.status == "approved") ? (
                                        <>
                                            <button className="btn btn-gold" onClick={() => decide("suspend", "suspended")}>Suspend</button>
                                            <button className="btn btn-danger" onClick={() => decide("deactivate", "deactivated")}>Deactivate</button>
                                        </>
                                    ) : (selected.status == "suspended" || selected.status == "deactivated") ? (
                                        <button className="btn btn-primary" onClick={() => run(
                                            () => axios.patch(API_URL + "/administrator/merchants/" + selected.merchantId + "/reactivate", {}, authHeader()),
                                            selected.businessName + " reactivated. A store that was rejected before goes back to Rejected."
                                        )}>Reactivate</button>
                                    ) : (<></>)
                                }
                            </div>
                        </div>
                    )
                }
            </div>
        </div>
    )
}
