"use client"

import { useEffect, useState } from "react"
import axios from "axios"
import { API_URL, authHeader, getErrorMessage } from "@/lib/api"
import { Order } from "@/lib/types"
import StatusBadge from "@/components/StatusBadge"
import Message from "@/components/Message"
import StatCard from "@/components/StatCard"
import Tabs from "@/components/Tabs"
import Initials from "@/components/Initials"

export type AdminUser = {
    userId: number,
    fullName: string,
    mobileNumber: string,
    registrationStatus: string,
    ekycStatus: string,
    accountStatus: string,
    createdAt: string,
}

export type LimitTracking = {
    limit_id: number,
    listing_id: number,
    period_type: string,
    purchase_count: number,
    period_start: string,
    period_end: string,
}


export default function AdminUsersPage() {

    let [users, setUsers] = useState<AdminUser[]>([])
    let [tab, setTab] = useState<string>("All")
    let [search, setSearch] = useState<string>("")
    let [reload, setReload] = useState<number>(0)

    let [selected, setSelected] = useState<AdminUser | null>(null)
    let [orders, setOrders] = useState<Order[]>([])
    let [tracking, setTracking] = useState<LimitTracking[]>([])

    let [success, setSuccess] = useState<string>("")
    let [error, setError] = useState<string>("")

    useEffect(() => {
        async function loadData() {
            try {
                const res = await axios.get<{ users: AdminUser[] }>(API_URL + "/administrator/users", authHeader())
                setUsers(res.data.users)
            }
            catch (err) {
                setError(getErrorMessage(err))
            }
        }

        loadData()
    }, [reload])

    async function openUser(u: AdminUser) {
        setSelected(u)

        try {
            const o = await axios.get<Order[]>(API_URL + "/orders/user/" + u.userId, authHeader())
            setOrders(o.data)

            const t = await axios.get<LimitTracking[]>(API_URL + "/purchase-limits/tracking/user/" + u.userId, authHeader())
            setTracking(t.data)
        }
        catch (err) {
            setError(getErrorMessage(err))
        }
    }

    async function suspend(u: AdminUser) {
        const reason = window.prompt("Reason to block " + u.fullName + ":")

        if (reason == null || reason.trim().length == 0) {
            return
        }

        setSuccess("")
        setError("")

        try {
            await axios.patch(API_URL + "/administrator/users/" + u.userId + "/suspend", { reason: reason.trim() }, authHeader())
            setSuccess(u.fullName + " was blocked.")
            setReload(reload + 1)
        }
        catch (err) {
            setError(getErrorMessage(err))
        }
    }

    async function reactivate(u: AdminUser) {
        setSuccess("")
        setError("")

        try {
            await axios.patch(API_URL + "/administrator/users/" + u.userId + "/reactivate", {}, authHeader())
            setSuccess(u.fullName + " was unblocked.")
            setReload(reload + 1)
        }
        catch (err) {
            setError(getErrorMessage(err))
        }
    }

    const word = search.trim().toLowerCase()

    const shown = users
        .filter((u) => (tab == "Active") ? u.accountStatus == "active" : (tab == "Blocked") ? u.accountStatus == "suspended" : (tab == "Pending eKYC") ? u.ekycStatus != "verified" : true)
        .filter((u) => (u.fullName + " " + u.mobileNumber + " #" + u.userId).toLowerCase().includes(word))


    return (
        <div>
            <Message success={success} error={error} />

            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-5 mb-6">
                <StatCard label="Total accounts" value={users.length} />
                <StatCard label="Active" value={users.filter((u) => u.accountStatus == "active").length} color="mint" />
                <StatCard label="Blocked" value={users.filter((u) => u.accountStatus == "suspended").length} />
                <StatCard label="Waiting for eKYC" value={users.filter((u) => u.ekycStatus != "verified").length} color="gold" />
            </div>

            {
                (selected) ? (
                    <div className="card p-6 mb-6">
                        <div className="flex items-center gap-3 mb-4">
                            <Initials name={selected.fullName} round />
                            <h2 className="text-xl font-bold">{selected.fullName} (#{selected.userId})</h2>
                            <button className="btn btn-white ml-auto" onClick={() => setSelected(null)}>Close</button>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                            <div>
                                <p className="font-semibold mb-1">Orders ({orders.length})</p>
                                {
                                    orders.map((o) => (
                                        <p key={o.order_id} className="flex justify-between border-b border-line py-2.5">
                                            <span>#{o.order_id} · Tk {o.total_amount}</span><StatusBadge status={o.order_status} />
                                        </p>
                                    ))
                                }
                            </div>
                            <div>
                                <p className="font-semibold mb-1">Purchase limit usage</p>
                                {(tracking.length == 0) ? (<p className="text-muted">No limited products bought.</p>) : (<></>)}
                                {
                                    tracking.map((t) => (
                                        <p key={t.limit_id + "-" + t.listing_id} className="border-b border-line py-2.5">
                                            Listing #{t.listing_id}: {t.purchase_count} bought this {t.period_type} period (ends {new Date(t.period_end).toLocaleString()})
                                        </p>
                                    ))
                                }
                            </div>
                        </div>
                    </div>
                ) : (<></>)
            }

            <div className="table-box">
                <div className="flex flex-wrap items-center gap-3 px-6 py-4">
                    <h2 className="text-xl font-bold mr-auto">All accounts</h2>
                    <Tabs options={["All", "Active", "Pending eKYC", "Blocked"]} value={tab} onChange={setTab} />
                    <input className="input w-full sm:w-64" type="text" placeholder="Search name, phone or ID..." value={search} onChange={(e) => setSearch(e.target.value)}></input>
                </div>
                <table className="table">
                    <thead>
                        <tr><th>Account</th><th>Phone</th><th>Joined</th><th>eKYC</th><th>Status</th><th>Action</th></tr>
                    </thead>
                    <tbody>
                        {
                            shown.map((u) => (
                                <tr key={u.userId}>
                                    <td>
                                        <span className="flex items-center gap-2.5">
                                            <Initials name={u.fullName} round />
                                            <span><span className="block font-semibold">{u.fullName}</span><span className="block text-xs text-muted">#{u.userId}</span></span>
                                        </span>
                                    </td>
                                    <td className="text-muted">{u.mobileNumber}</td>
                                    <td className="text-muted">{new Date(u.createdAt).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}</td>
                                    <td><StatusBadge status={u.ekycStatus} /></td>
                                    <td><StatusBadge status={(u.accountStatus == "suspended") ? "Blocked" : u.accountStatus} /></td>
                                    <td>
                                        <span className="flex gap-2">
                                            <button className="btn btn-white" onClick={() => openUser(u)}>View</button>
                                            {
                                                (u.accountStatus == "active") ? (
                                                    <button className="btn btn-danger" onClick={() => suspend(u)}>Block</button>
                                                ) : (
                                                    <button className="btn btn-mint" onClick={() => reactivate(u)}>Unblock</button>
                                                )
                                            }
                                        </span>
                                    </td>
                                </tr>
                            ))
                        }
                    </tbody>
                </table>
                <p className="text-muted px-6 py-4">Showing {shown.length} of {users.length}</p>
            </div>
        </div>
    )
}
