"use client"

import { useState } from "react"
import axios from "axios"
import Link from "next/link"
import { API_URL, authHeader, getErrorMessage } from "@/lib/api"
import { getRole } from "@/lib/auth"
import { notificationLink } from "@/lib/notificationLinks"
import { AppNotification } from "@/lib/types"
import Message from "@/components/Message"
import Tabs from "@/components/Tabs"
import Icon, { IconName } from "@/components/Icon"
import ListState from "@/components/ListState"
import Pagination from "@/components/Pagination"
import useFetch from "@/hooks/useFetch"
import usePages from "@/hooks/usePages"
import useSend from "@/hooks/useSend"


// picks an icon from words in the notification type
function iconFor(type: string): IconName {
    const t = type.toLowerCase()

    if (t.includes("order") || t.includes("pickup")) return "orders"
    if (t.includes("donation")) return "heart"
    if (t.includes("payment") || t.includes("refund")) return "wallet"
    if (t.includes("complaint")) return "complaint"
    if (t.includes("product") || t.includes("stock") || t.includes("expir")) return "package"
    if (t.includes("ekyc") || t.includes("merchant") || t.includes("account")) return "shield"
    return "bell"
}


export default function NotificationsPage() {

    let [onlyUnread, setOnlyUnread] = useState<boolean>(false)
    let [readError, setReadError] = useState<string>("")

    const { sending, error, send, clearError } = useSend()

    // read here, but maybe not yet in the list: shown as read at once
    let [readIds, setReadIds] = useState<number[]>([])

    const list = useFetch<AppNotification[]>((onlyUnread) ? "/notification/unread" : "/notification/my-notifications")
    const notifications = (list.data ?? []).map((n) => (readIds.includes(n.notificationId)) ? { ...n, isRead: true } : n)
    const { shown, page, totalPages, setPage } = usePages(notifications, 10)

    // not with useSend, because it stops a second click while the first one is sent,
    // and here that can be the click on another notification
    async function markRead(id: number) {
        setReadError("")
        setReadIds((old) => [...old, id])

        try {
            await axios.patch(API_URL + "/notification/" + id + "/read", {}, authHeader())
            window.dispatchEvent(new Event("notifications-updated"))
            list.reload()
        }
        catch (err) {
            setReadIds((old) => old.filter((x) => x != id))
            setReadError(getErrorMessage(err))
        }
    }

    async function markAllRead() {
        setReadError("")

        const ok = await send(() => axios.patch(API_URL + "/notification/read-all", {}, authHeader()))

        if (ok) {
            window.dispatchEvent(new Event("notifications-updated"))
            list.reload()
        }
    }

    const unread = notifications.filter((n) => n.isRead == false).length


    return (
        <div>
            <Message error={error || readError} />

            <div className="card overflow-hidden">
                <div className="flex flex-wrap items-center gap-3 px-4 sm:px-6 py-4 border-b border-line">
                    <h2 className="text-xl font-bold">Notifications</h2>
                    <span className="rounded-full bg-gold-tint text-gold-text text-xs font-semibold px-2.5 py-1 mr-auto">{(list.data) ? unread : "..."} unread</span>
                    <Tabs options={["All", "Unread"]} value={(onlyUnread) ? "Unread" : "All"} onChange={(t) => { setOnlyUnread(t == "Unread"); setPage(1); setReadError(""); clearError() }} />
                    <button className="btn btn-white" disabled={sending || unread == 0} onClick={markAllRead}>{(sending) ? "Please wait..." : "Mark all as read"}</button>
                </div>

                <ListState loading={list.loading} error={list.error} count={notifications.length} emptyText={(onlyUnread) ? "No unread notifications." : "No notifications yet."} onRetry={list.reload} />

                {
                    shown.map((n) => (
                        <div key={n.notificationId} className={(n.isRead) ? "relative flex items-start gap-3 sm:gap-4 px-4 sm:px-6 py-4 border-b border-line last:border-0 hover:bg-mint-soft" : "relative flex items-start gap-3 sm:gap-4 px-4 sm:px-6 py-4 border-b border-line last:border-0 bg-mint-soft hover:bg-mint"}>
                            <span className={(n.isRead) ? "size-11 shrink-0 rounded-[10px] bg-mint-soft text-primary flex items-center justify-center" : "size-11 shrink-0 rounded-[10px] bg-surface text-primary flex items-center justify-center"}>
                                <Icon name={iconFor(n.type)} />
                            </span>
                            <div className="flex-1 min-w-0">
                                {/* the after: part stretches the link over the whole row */}
                                <p><Link href={notificationLink(n, getRole())} className="font-semibold after:absolute after:inset-0" onClick={() => {
                                    if (n.isRead == false) {
                                        markRead(n.notificationId)
                                    }
                                }}>{n.title ?? n.type}</Link></p>
                                <p className="text-muted break-words">{n.message}</p>
                                {/* on a phone the date is here, so the text keeps the full width */}
                                <p className="sm:hidden text-xs text-muted mt-1">{new Date(n.createdAt).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}</p>
                                {(n.isRead == false) ? (<button className="link relative text-sm mt-1" onClick={() => markRead(n.notificationId)}>Mark as read</button>) : (<></>)}
                            </div>
                            <span className="hidden sm:block text-xs text-muted whitespace-nowrap pt-1">{new Date(n.createdAt).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}</span>
                            {(n.isRead == false) ? (<span className="size-2.5 shrink-0 rounded-full bg-gold mt-1.5"></span>) : (<></>)}
                        </div>
                    ))
                }
            </div>

            <div className="mt-5"><Pagination page={page} totalPages={totalPages} onChange={setPage} /></div>
        </div>
    )
}
