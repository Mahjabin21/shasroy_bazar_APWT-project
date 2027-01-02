"use client"
import Pagination from "@/components/Pagination"
import usePages from "@/hooks/usePages"
import useSend from "@/hooks/useSend"
import useFetch from "@/hooks/useFetch"
import { useToast } from "@/components/Toast"

import { useState } from "react"
import axios from "axios"
import { useSearchParams } from "next/navigation"
import { API_URL, authHeader } from "@/lib/api"
import Message from "@/components/Message"
import StatusBadge from "@/components/StatusBadge"
import Icon from "@/components/Icon"

export type EkycSummary = {
    ekycId: number,
    userId: number,
    fullName: string,
    mobileNumber: string,
    verificationStatus: string,
    submittedAt: string,
}

export type EkycDetails = EkycSummary & {
    dateOfBirth: string,
    nidNumber: string,
    nidFrontUrl: string,
    nidBackUrl: string,
    selfieUrl: string,
}


export default function AdminEkycPage() {

    // the application that a notification asks for; a decided one is no longer in the queue
    const itemId = Number(useSearchParams().get("item"))

    const queue = useFetch<{ applications: EkycSummary[] }>("/administrator/ekyc/pending")
    const applications = queue.data?.applications ?? []
    const [id, openApplication] = useState<number | null>(null)
    const detail = useFetch<{ application: EkycDetails }>(id ? "/administrator/ekyc/" + id : null)
    const selected = detail.data?.application
    const { send, sending, error } = useSend()
    const toast = useToast()

    async function decide(id: number, status: string) {
        if (await send(() => axios.patch(API_URL + "/administrator/ekyc/" + id + "/status", { status }, authHeader()))) {
            toast("Application #" + id + " marked " + status + ".")
            openApplication(null)
            queue.reload()
        }
    }

    const pager = usePages(applications, 10)

    return (
        <div>
            <div className="overflow-x-auto mb-3"><Pagination page={pager.page} totalPages={pager.totalPages} onChange={pager.setPage} /></div>
            <Message error={error || detail.error || queue.error} />
            {(queue.loading || detail.loading) && <p role="status">Loading verification...</p>}
            {(itemId > 0 && (queue.data || queue.error)) ? (<button hidden data-item-open={itemId} onClick={() => openApplication(itemId)}>Open application</button>) : (<></>)}

            <div className="grid grid-cols-1 xl:grid-cols-[380px_1fr] gap-6 items-start">
                <div className="card p-5">
                    <div className="flex items-center justify-between mb-3">
                        <h2 className="text-xl font-bold">eKYC queue</h2>
                        <span className="rounded-full bg-amber-100 text-amber-800 text-xs font-semibold px-2.5 py-1">{applications.length} pending</span>
                    </div>
                    {(!queue.loading && !queue.error && applications.length == 0) ? (<p className="text-muted">Nothing to review.</p>) : (<></>)}
                    {
                        pager.shown.map((a) => (
                            <button disabled={sending} key={a.ekycId} data-item={a.ekycId} onClick={() => openApplication(a.ekycId)}
                                className={(a.ekycId == selected?.ekycId)
                                    ? "w-full text-left rounded-xl border border-mint-line bg-mint p-3.5 cursor-pointer"
                                    : "w-full text-left rounded-xl border border-transparent p-3.5 hover:bg-mint-soft cursor-pointer"}>
                                <span className="flex justify-between">
                                    <span className={(a.ekycId == selected?.ekycId) ? "font-semibold text-primary" : "font-semibold"}>{a.fullName}</span>
                                    <span className="text-xs text-muted">{new Date(a.submittedAt).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}</span>
                                </span>
                                <span className="text-xs text-muted">#{a.userId} · {a.mobileNumber}</span>
                            </button>
                        ))
                    }
                </div>

                {
                    (selected == null) ? (
                        <div className="card p-6 text-muted">Click an application to check the documents.</div>
                    ) : (
                        <div className="card p-6" data-item={selected.ekycId}>
                            <div className="flex flex-wrap items-start justify-between gap-2 break-all mb-5">
                                <div>
                                    <h2 className="text-2xl font-bold">{selected.fullName}</h2>
                                    <p className="text-sm text-muted">Customer #{selected.userId} · submitted {new Date(selected.submittedAt).toLocaleString("en-GB")}</p>
                                </div>
                                {
                                    (selected.verificationStatus == "pending") ? (
                                        <span className="rounded-full bg-amber-100 text-amber-800 text-xs font-semibold px-2.5 py-1">Awaiting decision</span>
                                    ) : (<StatusBadge status={selected.verificationStatus} />)
                                }
                            </div>

                            <div className="grid grid-cols-1 md:grid-cols-3 gap-5 mb-5">
                                {
                                    [
                                        { label: "NID front", url: selected.nidFrontUrl },
                                        { label: "NID back", url: selected.nidBackUrl },
                                        { label: "Selfie", url: selected.selfieUrl },
                                    ].map((d) => (
                                        <div key={d.label}>
                                            <p className="text-sm text-muted mb-1.5">{d.label}</p>
                                            <a href={d.url} target="_blank" className="h-48 rounded-xl bg-mint-soft border border-mint-line text-primary flex flex-col items-center justify-center gap-1 hover:border-primary">
                                                <Icon name={(d.label == "Selfie") ? "users" : "card"} size={36} />
                                                <span className="font-semibold">Open {d.label}</span>
                                            </a>
                                        </div>
                                    ))
                                }
                            </div>

                            <div className="table-box">
                                <table className="table">
                                    <thead>
                                        <tr><th>Field</th><th>Entered by user</th></tr>
                                    </thead>
                                    <tbody>
                                        <tr><td className="font-semibold">Full name</td><td>{selected.fullName}</td></tr>
                                        <tr><td className="font-semibold">NID number</td><td>{selected.nidNumber}</td></tr>
                                        <tr><td className="font-semibold">Date of birth</td><td>{selected.dateOfBirth}</td></tr>
                                        <tr><td className="font-semibold">Mobile number</td><td>{selected.mobileNumber}</td></tr>
                                    </tbody>
                                </table>
                            </div>

                            {
                                (selected.verificationStatus == "pending") ? (
                                    <div className="flex flex-wrap justify-end gap-3 mt-6">
                                        <button disabled={sending} className="btn btn-danger" onClick={() => decide(selected.ekycId, "rejected")}>Reject</button>
                                        <button disabled={sending} className="btn btn-primary" onClick={() => decide(selected.ekycId, "verified")}>Verify identity</button>
                                    </div>
                                ) : (<></>)
                            }
                        </div>
                    )
                }
            </div>
        </div>
    )
}
