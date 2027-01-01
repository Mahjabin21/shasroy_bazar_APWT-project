"use client"

import { useState } from "react"
import axios from "axios"
import { useSearchParams } from "next/navigation"
import { API_URL, authHeader } from "@/lib/api"
import { Merchant, MerchantDocument, Zone } from "@/lib/types"
import StatusBadge from "@/components/StatusBadge"
import Message from "@/components/Message"
import ListState from "@/components/ListState"
import Pagination from "@/components/Pagination"
import ConfirmModal from "@/components/ConfirmModal"
import { useToast } from "@/components/Toast"
import useFetch from "@/hooks/useFetch"
import useSend from "@/hooks/useSend"
import usePages from "@/hooks/usePages"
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


// what the reason window says for each decision
type Decision = {
    action: string,
    title: string,
    text: string,
    confirmText: string,
    done: string,
}

const decisions: Record<string, Decision> = {
    reject: { action: "reject", title: "Reject", text: "The owner sees your reason and can correct the application.", confirmText: "Reject", done: "rejected" },
    suspend: { action: "suspend", title: "Suspend", text: "The owner cannot open the store and its products are hidden until you reactivate it.", confirmText: "Suspend", done: "suspended" },
    deactivate: { action: "deactivate", title: "Deactivate", text: "This closes the store. Its products are hidden.", confirmText: "Deactivate", done: "deactivated" },
}


export default function AdminMerchantsPage() {

    // the store that a notification asks for; it can be in another tab or on another page
    const itemId = Number(useSearchParams().get("item"))

    const showToast = useToast()
    const { sending, error, send, clearError } = useSend()

    let [pickedTab, setPickedTab] = useState<string>("Pending")
    let [selectedId, setSelectedId] = useState<number>(0)
    let [zoneToAdd, setZoneToAdd] = useState<number>(0)

    // the two windows that ask before an action
    let [decision, setDecision] = useState<Decision | null>(null)
    let [zoneToRemove, setZoneToRemove] = useState<MerchantZoneInfo | null>(null)

    const list = useFetch<{ merchants: Merchant[] }>("/administrator/merchants")
    // only the pending list includes the trade licence number
    const pending = useFetch<{ merchants: Merchant[] }>("/administrator/merchants/pending")
    const zones = useFetch<Zone[]>("/service-zones")

    // loaded only after a store is opened
    const files = useFetch<{ documents: MerchantDocument[] }>((selectedId) ? "/administrator/merchants/" + selectedId + "/documents" : null)
    const storeZones = useFetch<{ zones: MerchantZoneInfo[] }>((selectedId) ? "/merchant-zones/merchant/" + selectedId : null)

    const merchants = list.data?.merchants ?? []
    const documents = files.data?.documents ?? []
    const merchantZones = storeZones.data?.zones ?? []

    const selected = merchants.find((m) => m.merchantId == selectedId)
    const tradeLicence = pending.data?.merchants.find((m) => m.merchantId == selectedId)?.tradeLicenseRef

    // an open store decides the tab, so the list follows it after a decision
    const tab = (selected) ? tabOf(selected.status) : pickedTab
    const { shown, page, totalPages, setPage } = usePages(merchants.filter((m) => tabOf(m.status) == tab), 10)

    function closeWindows() {
        setDecision(null)
        setZoneToRemove(null)
        clearError()
    }

    // approve, reject, suspend, deactivate and reactivate
    async function changeStatus(m: Merchant, action: string, body: object, message: string) {
        const ok = await send(() => axios.patch(API_URL + "/administrator/merchants/" + m.merchantId + "/" + action, body, authHeader()))

        if (ok) {
            setDecision(null)
            showToast(message)
            list.reload()
            pending.reload()
        }
    }

    async function assignZone(m: Merchant) {
        const ok = await send(() => axios.post(API_URL + "/merchant-zones/assign", { merchantId: m.merchantId, zoneId: zoneToAdd }, authHeader()))

        if (ok) {
            showToast("Zone assigned.")
            setZoneToAdd(0)
            storeZones.reload()
        }
    }

    async function removeZone(m: Merchant, zone: MerchantZoneInfo) {
        const ok = await send(() => axios.delete(API_URL + "/merchant-zones/" + m.merchantId + "/" + zone.zoneId, authHeader()))

        if (ok) {
            setZoneToRemove(null)
            showToast("Zone removed.")
            storeZones.reload()
        }
    }


    return (
        <div>
            <Message error={(decision || zoneToRemove) ? "" : error || zones.error} />

            {
                (merchants.some((m) => m.merchantId == itemId)) ? (
                    <button hidden data-item-open={itemId} onClick={() => { setSelectedId(itemId); setZoneToAdd(0); clearError() }}>Open store</button>
                ) : (<></>)
            }

            {
                (selected && decision) ? (
                    <ConfirmModal title={decision.title + " " + selected.businessName + "?"} text={decision.text}
                        confirmText={decision.confirmText} askReason sending={sending} error={error}
                        onConfirm={(reason) => changeStatus(selected, decision.action, { reason: reason }, selected.businessName + " " + decision.done + ".")}
                        onClose={closeWindows} />
                ) : (selected && zoneToRemove) ? (
                    <ConfirmModal title={"Remove " + zoneToRemove.zoneName + "?"} text={"Customers in " + zoneToRemove.zoneName + " will no longer see the products of " + selected.businessName + "."}
                        confirmText="Remove" sending={sending} error={error}
                        onConfirm={() => removeZone(selected, zoneToRemove)}
                        onClose={closeWindows} />
                ) : (<></>)
            }

            <div className="grid grid-cols-1 xl:grid-cols-[1fr_600px] gap-6 items-start">
                <div className="table-box">
                    <div className="flex flex-wrap items-center gap-3 px-6 py-4">
                        <h2 className="text-xl font-bold mr-auto">{tab} merchants ({merchants.filter((m) => tabOf(m.status) == tab).length})</h2>
                        <Tabs options={["Pending", "Approved", "Rejected", "Blocked"]} value={tab} onChange={(t) => { setPickedTab(t); setSelectedId(0); setPage(1); clearError() }} />
                    </div>
                    <table className="table">
                        <thead>
                            <tr><th>Store</th><th>Owner</th><th>Mobile</th><th>Status</th></tr>
                        </thead>
                        <tbody>
                            {
                                shown.map((m) => (
                                    <tr key={m.merchantId} data-item={m.merchantId} className={(m.merchantId == selectedId) ? "row-active cursor-pointer" : "cursor-pointer hover:bg-mint-soft"} onClick={() => { setPickedTab(tab); setSelectedId(m.merchantId); setZoneToAdd(0); clearError() }}>
                                        <td><button className="font-semibold text-left py-2 cursor-pointer">{m.businessName}</button></td>
                                        <td className="text-muted">{m.contactPerson}</td>
                                        <td className="text-muted">{m.contactPhone}</td>
                                        <td><StatusBadge status={m.status} /></td>
                                    </tr>
                                ))
                            }
                        </tbody>
                    </table>
                    <ListState loading={list.loading} error={list.error} count={shown.length} emptyText="No merchants here." onRetry={list.reload} />
                    <div className="flex justify-end px-6 py-4 empty:hidden"><Pagination page={page} totalPages={totalPages} onChange={setPage} /></div>
                </div>

                {
                    (!selected) ? (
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
                                ...((selected.status == "pending") ? [{ label: "Trade licence", value: tradeLicence }] : []),
                            ]} />

                            <p className="font-semibold mt-5 mb-3">Documents ({documents.length})</p>
                            <ListState loading={files.loading} error={files.error} count={documents.length} emptyText="No documents yet." onRetry={files.reload} />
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
                            <ListState loading={storeZones.loading} error={storeZones.error} count={merchantZones.length} emptyText="No zones yet. The merchant cannot list products until a zone is assigned." onRetry={storeZones.reload} />
                            {
                                merchantZones.map((z) => (
                                    <div key={z.zoneId} className="flex items-center border-b border-line py-2.5">
                                        <span>{z.zoneName}</span>
                                        <button className="link-danger ml-auto" onClick={() => { clearError(); setZoneToRemove(z) }}>Remove</button>
                                    </div>
                                ))
                            }
                            <div className="flex gap-2 mt-3">
                                <select className="input flex-1 min-w-0" aria-label="Zone to assign" value={zoneToAdd} onChange={(e) => setZoneToAdd(Number(e.target.value))}>
                                    <option value={0}>-- assign a zone --</option>
                                    {
                                        (zones.data ?? []).map((z) => (
                                            <option key={z.zoneId} value={z.zoneId}>{z.zoneName} ({z.zoneStatus})</option>
                                        ))
                                    }
                                </select>
                                <button className="btn btn-mint" disabled={sending || zoneToAdd == 0} onClick={() => assignZone(selected)}>Assign</button>
                            </div>

                            <div className="flex flex-wrap gap-3 mt-5">
                                {
                                    (selected.status == "pending") ? (
                                        <>
                                            <button className="btn btn-danger" disabled={sending} onClick={() => { clearError(); setDecision(decisions.reject) }}>Reject</button>
                                            <button className="btn btn-primary" disabled={sending} onClick={() => changeStatus(selected, "approve", {}, selected.businessName + " approved.")}>Approve merchant</button>
                                        </>
                                    ) : (selected.status == "approved") ? (
                                        <>
                                            <button className="btn btn-gold" disabled={sending} onClick={() => { clearError(); setDecision(decisions.suspend) }}>Suspend</button>
                                            <button className="btn btn-danger" disabled={sending} onClick={() => { clearError(); setDecision(decisions.deactivate) }}>Deactivate</button>
                                        </>
                                    ) : (selected.status == "suspended" || selected.status == "deactivated") ? (
                                        <button className="btn btn-primary" disabled={sending} onClick={() => changeStatus(selected, "reactivate", {}, selected.businessName + " reactivated. A store that was rejected before goes back to Rejected.")}>Reactivate</button>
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
