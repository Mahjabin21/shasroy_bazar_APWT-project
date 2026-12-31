"use client"

import { useState } from "react"
import axios from "axios"
import { API_URL, authHeader } from "@/lib/api"
import { Order } from "@/lib/types"
import StatusBadge from "@/components/StatusBadge"
import Message from "@/components/Message"
import ListState from "@/components/ListState"
import Pagination from "@/components/Pagination"
import ConfirmModal from "@/components/ConfirmModal"
import { useToast } from "@/components/Toast"
import useFetch from "@/hooks/useFetch"
import useSend from "@/hooks/useSend"
import useDebounce from "@/hooks/useDebounce"
import usePages from "@/hooks/usePages"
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

    const showToast = useToast()
    const { sending, error, send, clearError } = useSend()

    let [tab, setTab] = useState<string>("All")
    let [search, setSearch] = useState<string>("")

    let [selected, setSelected] = useState<AdminUser | null>(null)
    let [blocking, setBlocking] = useState<AdminUser | null>(null)

    const list = useFetch<{ users: AdminUser[] }>("/administrator/users")

    // loaded only after an account is opened with View
    const orders = useFetch<Order[]>((selected) ? "/orders/user/" + selected.userId : null)
    const tracking = useFetch<LimitTracking[]>((selected) ? "/purchase-limits/tracking/user/" + selected.userId : null)

    async function suspend(u: AdminUser, reason: string) {
        const ok = await send(() => axios.patch(API_URL + "/administrator/users/" + u.userId + "/suspend", { reason: reason }, authHeader()))

        if (ok) {
            setBlocking(null)
            showToast(u.fullName + " was blocked.")
            list.reload()
        }
    }

    async function reactivate(u: AdminUser) {
        const ok = await send(() => axios.patch(API_URL + "/administrator/users/" + u.userId + "/reactivate", {}, authHeader()))

        if (ok) {
            showToast(u.fullName + " was unblocked.")
            list.reload()
        }
    }

    const users = list.data?.users ?? []
    const word = useDebounce(search, 250).trim().toLowerCase()

    const found = users
        .filter((u) => (tab == "Active") ? u.accountStatus == "active" : (tab == "Blocked") ? u.accountStatus == "suspended" : (tab == "Pending eKYC") ? u.ekycStatus != "verified" : true)
        .filter((u) => (u.fullName + " " + u.mobileNumber + " #" + u.userId).toLowerCase().includes(word))

    const { shown, page, totalPages, setPage } = usePages(found, 10)


    return (
        <div>
            <Message error={(blocking) ? "" : error} />

            {
                (blocking) ? (
                    <ConfirmModal title={"Block " + blocking.fullName + "?"} text="This person cannot log in until you unblock the account. If they own a store, its products are hidden too."
                        confirmText="Block" askReason sending={sending} error={error}
                        onConfirm={(reason) => suspend(blocking, reason)}
                        onClose={() => { setBlocking(null); clearError() }} />
                ) : (<></>)
            }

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
                                <p className="font-semibold mb-1">Orders ({orders.data?.length ?? 0})</p>
                                <ListState loading={orders.loading} error={orders.error} count={orders.data?.length ?? 0} emptyText="No orders yet." onRetry={orders.reload} />
                                {
                                    orders.data?.map((o) => (
                                        <p key={o.order_id} className="flex justify-between border-b border-line py-2.5">
                                            <span>#{o.order_id} · Tk {o.total_amount}</span><StatusBadge status={o.order_status} />
                                        </p>
                                    ))
                                }
                            </div>
                            <div>
                                <p className="font-semibold mb-1">Purchase limit usage</p>
                                <ListState loading={tracking.loading} error={tracking.error} count={tracking.data?.length ?? 0} emptyText="No limited products bought." onRetry={tracking.reload} />
                                {
                                    tracking.data?.map((t) => (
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
                    <input className="input w-full sm:w-64" type="text" aria-label="Search accounts" placeholder="Search name, phone or ID..." value={search} onChange={(e) => setSearch(e.target.value)}></input>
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
                                            <button className="btn btn-white" onClick={() => setSelected(u)}>View</button>
                                            {
                                                (u.accountStatus == "active") ? (
                                                    <button className="btn btn-danger" onClick={() => { clearError(); setBlocking(u) }}>Block</button>
                                                ) : (
                                                    <button className="btn btn-mint" disabled={sending} onClick={() => reactivate(u)}>Unblock</button>
                                                )
                                            }
                                        </span>
                                    </td>
                                </tr>
                            ))
                        }
                    </tbody>
                </table>
                <ListState loading={list.loading} error={list.error} count={found.length} emptyText="No accounts match. Try another name, phone number or ID." onRetry={list.reload} />
                <div className="flex flex-wrap items-center justify-between gap-3 px-6 py-4">
                    <p className="text-muted">Showing {shown.length} of {found.length}</p>
                    <Pagination page={page} totalPages={totalPages} onChange={setPage} />
                </div>
            </div>
        </div>
    )
}
