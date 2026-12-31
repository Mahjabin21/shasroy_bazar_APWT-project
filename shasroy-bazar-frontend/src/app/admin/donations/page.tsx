"use client"

import { useEffect, useState } from "react"
import axios from "axios"
import { API_URL, authHeader, getErrorMessage } from "@/lib/api"
import { Donation, Organization } from "@/lib/types"
import StatusBadge from "@/components/StatusBadge"
import Message from "@/components/Message"


export default function AdminDonationsPage() {

    let [donations, setDonations] = useState<Donation[]>([])
    let [organizations, setOrganizations] = useState<Organization[]>([])
    let [chosenOrg, setChosenOrg] = useState<Record<number, number>>({})
    let [reload, setReload] = useState<number>(0)
    let [success, setSuccess] = useState<string>("")
    let [error, setError] = useState<string>("")

    useEffect(() => {
        async function loadData() {
            try {
                const d = await axios.get<Donation[]>(API_URL + "/donations", authHeader())
                setDonations(d.data)

                const o = await axios.get<Organization[]>(API_URL + "/organizations", authHeader())
                // donations can only go to verified organisations
                setOrganizations(o.data.filter((org) => org.organization_status == "verified"))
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
            setReload(reload + 1)
        }
        catch (err) {
            setError(getErrorMessage(err))
        }
    }

    function allocate(donationId: number) {
        const orgId = chosenOrg[donationId] ?? 0

        if (orgId == 0) {
            setError("Choose an organisation first.")
            return
        }
        run(() => axios.patch(API_URL + "/donations/allocate/" + donationId, { org_id: orgId }, authHeader()), "Donation #" + donationId + " allocated.")
    }

    function reject(donationId: number) {
        const reason = window.prompt("Reason for rejecting donation #" + donationId + ":")

        if (reason == null || reason.trim().length == 0) {
            return
        }
        run(() => axios.patch(API_URL + "/donations/reject/" + donationId, { rejection_reason: reason.trim() }, authHeader()), "Donation #" + donationId + " rejected.")
    }


    return (
        <div>
            <p className="text-muted mb-6">Pending → Allocated to a verified organisation → Delivered, or Pending → Rejected.</p>

            <Message success={success} error={error} />

            {
                (donations.length == 0) ? (<p className="text-muted">No donations yet.</p>) : (<></>)
            }

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {
                    donations.map((d) => (
                        <div key={d.donation_id} data-item={d.donation_id} className="card p-5">
                            <div className="flex justify-between items-center">
                                <p className="font-bold">#{d.donation_id} · {d.listing.productName}</p>
                                <StatusBadge status={d.donation_status} />
                            </div>
                            <p className="text-sm text-muted">{Number(d.quantity)} {d.listing.unit} · zone {d.zone?.zoneName}</p>
                            <p className="text-sm text-muted">
                                Donor: {(d.merchant) ? "Merchant " + d.merchant.businessName : (d.user) ? "Customer " + d.user.fullName : "unknown"}
                            </p>
                            {(d.allocatedOrg) ? (<p className="text-sm text-muted">Allocated to {d.allocatedOrg.org_name}</p>) : (<></>)}
                            {(d.rejection_reason) ? (<p className="text-sm text-danger">Rejected: {d.rejection_reason}</p>) : (<></>)}

                            {
                                (d.donation_status == "pending") ? (
                                    <div className="flex flex-wrap gap-2 mt-3">
                                        <select className="input w-full sm:w-auto sm:flex-1" value={chosenOrg[d.donation_id] ?? 0} onChange={(e) => {
                                            setChosenOrg({ ...chosenOrg, [d.donation_id]: Number(e.target.value) })
                                        }}>
                                            <option value={0}>-- organisation --</option>
                                            {organizations.map((o) => (<option key={o.org_id} value={o.org_id}>{o.org_name}</option>))}
                                        </select>
                                        <button className="btn btn-primary" onClick={() => allocate(d.donation_id)}>Allocate</button>
                                        <button className="btn btn-danger" onClick={() => reject(d.donation_id)}>Reject</button>
                                    </div>
                                ) : (d.donation_status == "allocated") ? (
                                    <button className="btn btn-primary mt-3" onClick={() => run(
                                        () => axios.patch(API_URL + "/donations/deliver/" + d.donation_id, {}, authHeader()),
                                        "Donation #" + d.donation_id + " marked delivered."
                                    )}>Mark delivered</button>
                                ) : (<></>)
                            }
                        </div>
                    ))
                }
            </div>
        </div>
    )
}
