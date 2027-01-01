"use client"

import { useEffect, useState } from "react"
import axios from "axios"
import Link from "next/link"
import { API_URL, authHeader, getErrorMessage } from "@/lib/api"
import { getRole } from "@/lib/auth"
import { notificationLink } from "@/lib/notificationLinks"
import { AppNotification } from "@/lib/types"
import Message from "@/components/Message"
import Tabs from "@/components/Tabs"
import Icon, { IconName } from "@/components/Icon"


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

    let [notifications, setNotifications] = useState<AppNotification[]>([])
    let [onlyUnread, setOnlyUnread] = useState<boolean>(false)
    let [reload, setReload] = useState<number>(0)
    let [loading, setLoading] = useState<boolean>(true)
    let [error, setError] = useState<string>("")

    useEffect(() => {
        async function loadData() {
            try {
                const url = (onlyUnread) ? "/notification/unread" : "/notification/my-notifications"
                const res = await axios.get<AppNotification[]>(API_URL + url, authHeader())
                setNotifications(res.data)
            }
            catch (err) {
                setError(getErrorMessage(err))
            }
            finally {
                setLoading(false)
            }
        }

        loadData()
    }, [onlyUnread, reload])

    async function markRead(id: number) {
        // shown as read at once, also when the person comes back to this page
        setNotifications((old) => old.map((n) => (n.notificationId == id) ? { ...n, isRead: true } : n))

        try {
            await axios.patch(API_URL + "/notification/" + id + "/read", {}, authHeader())
            window.dispatchEvent(new Event("notifications-updated"))
            setReload((old) => old + 1)
        }
        catch (err) {
            setError(getErrorMessage(err))
        }
    }

    async function markAllRead() {
        try {
            await axios.patch(API_URL + "/notification/read-all", {}, authHeader())
            window.dispatchEvent(new Event("notifications-updated"))
            setReload((old) => old + 1)
        }
        catch (err) {
            setError(getErrorMessage(err))
        }
    }

    const unread = notifications.filter((n) => n.isRead == false).length


    return (
        <div>
            <Message error={error} />

            <div className="card overflow-hidden">
                <div className="flex flex-wrap items-center gap-3 px-6 py-4 border-b border-line">
                    <h2 className="text-xl font-bold">Notifications</h2>
                    <span className="rounded-full bg-gold-tint text-gold-text text-xs font-semibold px-2.5 py-1 mr-auto">{unread} unread</span>
                    <Tabs options={["All", "Unread"]} value={(onlyUnread) ? "Unread" : "All"} onChange={(t) => setOnlyUnread(t == "Unread")} />
                    <button className="btn btn-white" onClick={markAllRead}>Mark all as read</button>
                </div>

                {
                    (loading) ? (<p className="p-6">Loading...</p>) : (notifications.length == 0) ? (
                        <p className="text-muted p-6">No notifications.</p>
                    ) : (
                        notifications.map((n) => (
                            <div key={n.notificationId} className={(n.isRead) ? "relative flex items-start gap-4 px-6 py-4 border-b border-line last:border-0 hover:bg-mint-soft" : "relative flex items-start gap-4 px-6 py-4 border-b border-line last:border-0 bg-mint-soft hover:bg-mint"}>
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
                                    <p className="text-muted">{n.message}</p>
                                    {/* on a phone the date is here, so the text keeps the full width */}
                                    <p className="sm:hidden text-xs text-muted mt-1">{new Date(n.createdAt).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}</p>
                                    {(n.isRead == false) ? (<button className="link relative text-sm mt-1" onClick={() => markRead(n.notificationId)}>Mark as read</button>) : (<></>)}
                                </div>
                                <span className="hidden sm:block text-xs text-muted whitespace-nowrap pt-1">{new Date(n.createdAt).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}</span>
                                {(n.isRead == false) ? (<span className="size-2.5 shrink-0 rounded-full bg-gold mt-1.5"></span>) : (<></>)}
                            </div>
                        ))
                    )
                }
            </div>
        </div>
    )
}
