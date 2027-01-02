"use client"

import { useState } from "react"
import axios from "axios"
import dynamic from "next/dynamic"
import { API_URL, authHeader } from "@/lib/api"
import { Organization } from "@/lib/types"
import StatusBadge from "@/components/StatusBadge"
import Message from "@/components/Message"
import Tabs from "@/components/Tabs"
import InfoGrid from "@/components/InfoGrid"
import ListState from "@/components/ListState"
import ConfirmModal from "@/components/ConfirmModal"
import { useToast } from "@/components/Toast"
import useFetch from "@/hooks/useFetch"
import useSend from "@/hooks/useSend"

// a window: its code is loaded when it is opened
const EditOrganization = dynamic(() => import("./EditOrganization"))


export default function AdminOrganizationsPage() {

    const showToast = useToast()
    const { sending, error, send, clearError } = useSend()

    const list = useFetch<Organization[]>("/organizations")
    const organizations = list.data ?? []

    let [tab, setTab] = useState<string>("Pending")
    let [selectedId, setSelectedId] = useState<number>(0)

    // the window that asks before "reject" or "delete"
    let [asking, setAsking] = useState<"" | "reject" | "delete">("")

    // the organisation in the "edit" window
    let [editing, setEditing] = useState<Organization | null>(null)

    function openOrg(id: number) {
        setSelectedId(id)
        clearError()
    }

    // nextTab: where the organisation is after the decision, so the admin sees the result
    async function run(o: Organization, action: () => Promise<unknown>, message: string, nextTab: string) {
        setSelectedId(o.org_id)

        const ok = await send(action)

        if (ok) {
            setAsking("")
            setTab(nextTab)
            showToast(message)
        }

        // also after an error: another admin may have decided already
        list.reload()
    }

    const shown = organizations.filter((o) => o.organization_status == tab.toLowerCase())

    // nothing picked yet: show the first one. A picked organisation that moved to another tab is not
    // replaced, so a second click never decides about the next one
    const selected = (selectedId == 0) ? shown[0] : shown.find((o) => o.org_id == selectedId)


    return (
        <div>
            {
                (selected && asking == "reject") ? (
                    <ConfirmModal title={"Reject " + selected.org_name + "?"} text="The owner sees your reason. This cannot be undone." confirmText="Reject organisation" askReason sending={sending} error={error}
                        onConfirm={(reason) => run(selected, () => axios.patch(API_URL + "/organizations/reject-organization/" + selected.org_id, { reason: reason }, authHeader()), selected.org_name + " rejected.", "Rejected")}
                        onClose={() => { setAsking(""); clearError() }} />
                ) : (selected && asking == "delete") ? (
                    <ConfirmModal title={"Delete " + selected.org_name + "?"} text="This cannot be undone." confirmText="Delete" sending={sending} error={error}
                        onConfirm={() => run(selected, () => axios.delete(API_URL + "/organizations/" + selected.org_id, authHeader()), selected.org_name + " deleted.", tab)}
                        onClose={() => { setAsking(""); clearError() }} />
                ) : (<></>)
            }

            {(editing) ? (<EditOrganization organization={editing} onClose={() => { setEditing(null); list.reload() }} />) : (<></>)}

            {/* outside the card, so it stays when the organisation moved to another tab */}
            <Message error={(asking) ? "" : error} />

            <div className="grid grid-cols-1 xl:grid-cols-[1fr_600px] gap-6 items-start">
                <div className="table-box">
                    <div className="flex flex-wrap items-center gap-3 px-6 py-4">
                        <h2 className="text-xl font-bold mr-auto">{tab} organisations ({(list.data) ? shown.length : "..."})</h2>
                        <Tabs options={["Pending", "Verified", "Rejected"]} value={tab} onChange={(t) => { setTab(t); openOrg(0) }} />
                    </div>
                    <table className="table">
                        <thead>
                            <tr><th>Organisation</th><th>Contact</th><th>Mobile</th><th>Status</th></tr>
                        </thead>
                        <tbody>
                            {
                                shown.map((o) => (
                                    <tr key={o.org_id} className={(o.org_id == selected?.org_id) ? "row-active cursor-pointer" : "cursor-pointer hover:bg-mint-soft"} onClick={() => openOrg(o.org_id)}>
                                        <td><button className="font-semibold text-left py-2 cursor-pointer">{o.org_name}</button></td>
                                        <td className="text-muted">{o.contact_person}</td>
                                        <td className="text-muted">{o.contact_phone}</td>
                                        <td><StatusBadge status={o.organization_status} /></td>
                                    </tr>
                                ))
                            }
                        </tbody>
                    </table>
                    <ListState loading={list.loading} error={list.error} count={shown.length} emptyText="No organisations here." onRetry={list.reload} />
                </div>

                {
                    (selected) ? (
                        <div className="card p-6">
                            <div className="flex items-start justify-between gap-3 mb-4">
                                <div className="min-w-0">
                                    <h2 className="text-[22px] font-bold break-words">{selected.org_name}</h2>
                                    <p className="text-sm text-muted">Organisation ID #{selected.org_id}</p>
                                </div>
                                <StatusBadge status={selected.organization_status} />
                            </div>

                            <InfoGrid items={[
                                { label: "Contact person", value: selected.contact_person },
                                { label: "Mobile", value: selected.contact_phone },
                                { label: "Account", value: selected.user?.fullName },
                                { label: "Account mobile", value: selected.user?.mobileNumber },
                                { label: "Verified", value: (selected.verified_at) ? new Date(selected.verified_at).toLocaleDateString("en-GB") : "Not yet" },
                                { label: "Rejection reason", value: selected.rejection_reason ?? "None" },
                            ]} />

                            <p className="rounded-xl bg-gold-tint border border-gold-line text-gold-text font-medium p-4 mt-4">Verified organisations can receive donations and run advertisements.</p>

                            <div className="flex flex-wrap gap-3 mt-5">
                                {
                                    (selected.organization_status == "pending") ? (
                                        <>
                                            <button className="btn btn-danger" disabled={sending} onClick={() => { clearError(); setAsking("reject") }}>Reject</button>
                                            <button className="btn btn-primary" disabled={sending} onClick={() => run(
                                                selected,
                                                () => axios.patch(API_URL + "/organizations/verify-organization/" + selected.org_id, {}, authHeader()),
                                                selected.org_name + " verified.",
                                                "Verified"
                                            )}>{(sending) ? "Please wait..." : "Approve organisation"}</button>
                                        </>
                                    ) : (<></>)
                                }
                                <button className="link ml-auto" disabled={sending} onClick={() => { clearError(); setSelectedId(selected.org_id); setEditing(selected) }}>Edit</button>
                                <button className="link-danger" disabled={sending} onClick={() => { clearError(); setAsking("delete") }}>Delete</button>
                            </div>
                        </div>
                    ) : (<></>)
                }
            </div>
        </div>
    )
}
