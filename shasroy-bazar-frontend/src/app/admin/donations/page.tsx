"use client"

import { useState } from "react"
import axios from "axios"
import { API_URL, authHeader } from "@/lib/api"
import { Donation, Organization } from "@/lib/types"
import { daysLeft } from "@/lib/dates"
import StatusBadge from "@/components/StatusBadge"
import DaysLeft from "@/components/DaysLeft"
import ListState from "@/components/ListState"
import ConfirmModal from "@/components/ConfirmModal"
import { useToast } from "@/components/Toast"
import useFetch from "@/hooks/useFetch"
import useSend from "@/hooks/useSend"


export default function AdminDonationsPage() {

    const showToast = useToast()
    const { sending, error, send, clearError } = useSend()

    const list = useFetch<Donation[]>("/donations")
    const donations = list.data ?? []

    // donations can only go to verified organisations
    const orgList = useFetch<Organization[]>("/organizations")
    const organizations = (orgList.data ?? []).filter((o) => o.organization_status == "verified")

    let [chosenOrg, setChosenOrg] = useState<Record<number, number>>({})

    // the donation that the admin works on: its error is shown in its own card
    let [activeId, setActiveId] = useState<number>(0)
    let [orgError, setOrgError] = useState<string>("")
    let [rejecting, setRejecting] = useState<Donation | null>(null)

    async function run(donationId: number, action: () => Promise<unknown>, message: string) {
        setActiveId(donationId)
        setOrgError("")

        const ok = await send(action)

        if (ok) {
            setRejecting(null)
            showToast(message)
        }

        // also after an error: another admin may have decided already
        list.reload()
    }

    function allocate(donationId: number) {
        const orgId = chosenOrg[donationId] ?? 0

        if (orgId == 0) {
            clearError()
            setActiveId(donationId)
            setOrgError("Choose an organisation first.")
            return
        }
        run(donationId, () => axios.patch(API_URL + "/donations/allocate/" + donationId, { org_id: orgId }, authHeader()), "Donation #" + donationId + " allocated.")
    }


    return (
        <div>
            <p className="text-muted mb-6">Pending → Allocated to a verified organisation → Delivered, or Pending → Rejected.</p>

            <ListState loading={list.loading} error={list.error || orgList.error} count={donations.length} emptyText="No donations yet." onRetry={() => { list.reload(); orgList.reload() }} />

            {
                (rejecting) ? (
                    <ConfirmModal title={"Reject donation #" + rejecting.donation_id + "?"} text={(rejecting.merchant) ? "The stock goes back to the store. The donor sees your reason." : "The donor sees your reason."}
                        confirmText="Reject donation" askReason maxLength={255} sending={sending} error={error}
                        onConfirm={(reason) => run(rejecting.donation_id, () => axios.patch(API_URL + "/donations/reject/" + rejecting.donation_id, { rejection_reason: reason }, authHeader()), "Donation #" + rejecting.donation_id + " rejected.")}
                        onClose={() => { setRejecting(null); clearError() }} />
                ) : (<></>)
            }

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {
                    donations.map((d) => (
                        <div key={d.donation_id} data-item={d.donation_id} className="card p-5">
                            <div className="flex justify-between items-center gap-3">
                                <p className="font-bold break-words min-w-0">#{d.donation_id} · {d.listing.productName}</p>
                                <StatusBadge status={d.donation_status} />
                            </div>
                            <p className="text-sm text-muted">{Number(d.quantity)} {d.listing.unit} · zone {d.zone?.zoneName}</p>
                            {
                                (d.donation_status == "pending") ? (
                                    <p className="text-sm text-muted my-1">Expires {d.listing.expiryDate.slice(0, 10)} <DaysLeft expiryDate={d.listing.expiryDate} /></p>
                                ) : (<></>)
                            }
                            <p className="text-sm text-muted break-words">
                                Donor: {(d.merchant) ? "Merchant " + d.merchant.businessName : (d.user) ? "Customer " + d.user.fullName : "unknown"}
                            </p>
                            {(d.allocatedOrg) ? (<p className="text-sm text-muted break-words">Allocated to {d.allocatedOrg.org_name}</p>) : (<></>)}
                            {(d.rejection_reason) ? (<p className="text-sm text-danger break-words">Rejected: {d.rejection_reason}</p>) : (<></>)}

                            {
                                (d.donation_status == "pending") ? (
                                    <div className="flex flex-wrap gap-2 mt-3">
                                        <select className="input w-full sm:w-auto sm:flex-1 min-w-0" aria-label={"Organisation for donation #" + d.donation_id} value={chosenOrg[d.donation_id] ?? 0} onChange={(e) => {
                                            setChosenOrg({ ...chosenOrg, [d.donation_id]: Number(e.target.value) })
                                        }}>
                                            <option value={0}>{(orgList.data && organizations.length == 0) ? "No verified organisation yet" : "-- organisation --"}</option>
                                            {organizations.map((o) => (<option key={o.org_id} value={o.org_id}>{o.org_name}</option>))}
                                        </select>
                                        <button className="btn btn-primary" disabled={sending || daysLeft(d.listing.expiryDate) < 0} onClick={() => allocate(d.donation_id)}>Allocate</button>
                                        <button className="btn btn-danger" disabled={sending} onClick={() => { clearError(); setOrgError(""); setRejecting(d) }}>Reject</button>
                                    </div>
                                ) : (d.donation_status == "allocated") ? (
                                    <button className="btn btn-primary mt-3" disabled={sending} onClick={() => run(
                                        d.donation_id,
                                        () => axios.patch(API_URL + "/donations/deliver/" + d.donation_id, {}, authHeader()),
                                        "Donation #" + d.donation_id + " marked delivered."
                                    )}>Mark delivered</button>
                                ) : (<></>)
                            }
                            {
                                (d.donation_status == "pending" && daysLeft(d.listing.expiryDate) < 0) ? (
                                    <p className="text-sm text-danger mt-2">This food has expired, so it can only be rejected.</p>
                                ) : (<></>)
                            }
                            <span className="error-text block" role="alert">{(d.donation_id == activeId && rejecting == null) ? orgError || error : ""}</span>
                        </div>
                    ))
                }
            </div>
        </div>
    )
}
