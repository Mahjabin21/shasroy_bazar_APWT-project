"use client"

import { useEffect, useState } from "react"
import axios from "axios"
import { API_URL, authHeader, getErrorMessage } from "@/lib/api"
import { Organization } from "@/lib/types"
import StatusBadge from "@/components/StatusBadge"
import Message from "@/components/Message"
import Tabs from "@/components/Tabs"
import InfoGrid from "@/components/InfoGrid"


export default function AdminOrganizationsPage() {

    let [organizations, setOrganizations] = useState<Organization[]>([])
    let [tab, setTab] = useState<string>("Pending")
    let [selectedId, setSelectedId] = useState<number>(0)
    let [reason, setReason] = useState<string>("")
    let [reload, setReload] = useState<number>(0)
    let [success, setSuccess] = useState<string>("")
    let [error, setError] = useState<string>("")

    useEffect(() => {
        async function loadData() {
            try {
                const res = await axios.get<Organization[]>(API_URL + "/organizations", authHeader())
                setOrganizations(res.data)
            }
            catch (err) {
                setError(getErrorMessage(err))
            }
        }

        loadData()
    }, [reload])

    async function run(action: () => Promise<unknown>, message: string) {
        setSuccess("")
        setError("")

        try {
            await action()
            setSuccess(message)
            setReason("")
            setReload(reload + 1)
        }
        catch (err) {
            setError(getErrorMessage(err))
        }
    }

    function reject(o: Organization) {
        if (reason.trim().length == 0) {
            setSuccess("")
            setError("A reason is required.")
            return
        }
        run(() => axios.patch(API_URL + "/organizations/reject-organization/" + o.org_id, { reason: reason.trim() }, authHeader()), o.org_name + " rejected.")
    }

    function remove(o: Organization) {
        if (window.confirm("Delete " + o.org_name + "? This cannot be undone.")) {
            run(() => axios.delete(API_URL + "/organizations/" + o.org_id, authHeader()), o.org_name + " deleted.")
        }
    }

    const shown = organizations.filter((o) => o.organization_status == tab.toLowerCase())
    const selected = shown.find((o) => o.org_id == selectedId) ?? shown[0]


    return (
        <div>
            <Message success={success} error={error} />

            <div className="grid grid-cols-1 xl:grid-cols-[1fr_600px] gap-6 items-start">
                <div className="table-box">
                    <div className="flex flex-wrap items-center gap-3 px-6 py-4">
                        <h2 className="text-xl font-bold mr-auto">{tab} organisations ({shown.length})</h2>
                        <Tabs options={["Pending", "Verified", "Rejected"]} value={tab} onChange={(t) => { setTab(t); setSelectedId(0) }} />
                    </div>
                    <table className="table">
                        <thead>
                            <tr><th>Organisation</th><th>Contact</th><th>Mobile</th><th>Status</th></tr>
                        </thead>
                        <tbody>
                            {
                                shown.map((o) => (
                                    <tr key={o.org_id} className={(o.org_id == selected?.org_id) ? "row-active cursor-pointer" : "cursor-pointer hover:bg-mint-soft"} onClick={() => setSelectedId(o.org_id)}>
                                        <td><button className="font-semibold text-left py-2 cursor-pointer">{o.org_name}</button></td>
                                        <td className="text-muted">{o.contact_person}</td>
                                        <td className="text-muted">{o.contact_phone}</td>
                                        <td><StatusBadge status={o.organization_status} /></td>
                                    </tr>
                                ))
                            }
                        </tbody>
                    </table>
                    {(shown.length == 0) ? (<p className="text-muted p-6">No organisations here.</p>) : (<></>)}
                </div>

                {
                    (selected) ? (
                        <div className="card p-6">
                            <div className="flex items-start justify-between mb-4">
                                <div>
                                    <h2 className="text-[22px] font-bold">{selected.org_name}</h2>
                                    <p className="text-[13px] text-muted">Organisation ID #{selected.org_id}</p>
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

                            {
                                (selected.organization_status == "pending") ? (
                                    <>
                                        <label className="label mt-5">Reason (needed to reject)</label>
                                        <input className="input w-full" type="text" id="reason" placeholder="e.g. Contact number does not answer" value={reason} onChange={(e) => setReason(e.target.value)}></input>
                                    </>
                                ) : (<></>)
                            }

                            <div className="flex flex-wrap gap-3 mt-5">
                                {
                                    (selected.organization_status == "pending") ? (
                                        <>
                                            <button className="btn btn-danger" onClick={() => reject(selected)}>Reject</button>
                                            <button className="btn btn-primary" onClick={() => run(
                                                () => axios.patch(API_URL + "/organizations/verify-organization/" + selected.org_id, {}, authHeader()),
                                                selected.org_name + " verified."
                                            )}>Approve organisation</button>
                                        </>
                                    ) : (<></>)
                                }
                                <button className="link-danger ml-auto" onClick={() => remove(selected)}>Delete</button>
                            </div>
                        </div>
                    ) : (<></>)
                }
            </div>
        </div>
    )
}
