"use client"

import { useEffect, useState } from "react"
import axios from "axios"
import { useSearchParams } from "next/navigation"
import { API_URL, authHeader, getErrorMessage } from "@/lib/api"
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

    let [applications, setApplications] = useState<EkycSummary[]>([])
    let [selected, setSelected] = useState<EkycDetails | null>(null)
    let [reload, setReload] = useState<number>(0)
    let [success, setSuccess] = useState<string>("")
    let [error, setError] = useState<string>("")

    useEffect(() => {
        async function loadData() {
            try {
                const res = await axios.get<{ applications: EkycSummary[] }>(API_URL + "/administrator/ekyc/pending", authHeader())
                setApplications(res.data.applications)
            }
            catch (err) {
                setError(getErrorMessage(err))
            }
        }

        loadData()
    }, [reload])

    async function openApplication(id: number) {
        try {
            const res = await axios.get<{ application: EkycDetails }>(API_URL + "/administrator/ekyc/" + id, authHeader())
            setSelected(res.data.application)
        }
        catch (err) {
            setError(getErrorMessage(err))
        }
    }

    async function decide(id: number, status: string) {
        setSuccess("")
        setError("")

        try {
            await axios.patch(API_URL + "/administrator/ekyc/" + id + "/status", { status: status }, authHeader())
            setSuccess("Application #" + id + " marked " + status + ".")
            setSelected(null)
            setReload(reload + 1)
        }
        catch (err) {
            setError(getErrorMessage(err))
        }
    }


    return (
        <div>
            <Message success={success} error={error} />
            {(itemId > 0) ? (<button hidden data-item-open={itemId} onClick={() => openApplication(itemId)}>Open application</button>) : (<></>)}

            <div className="grid grid-cols-1 xl:grid-cols-[380px_1fr] gap-6 items-start">
                <div className="card p-5">
                    <div className="flex items-center justify-between mb-3">
                        <h2 className="text-xl font-bold">eKYC queue</h2>
                        <span className="rounded-full bg-amber-100 text-amber-800 text-xs font-semibold px-2.5 py-1">{applications.length} pending</span>
                    </div>
                    {(applications.length == 0) ? (<p className="text-muted">Nothing to review.</p>) : (<></>)}
                    {
                        applications.map((a) => (
                            <button key={a.ekycId} data-item={a.ekycId} onClick={() => openApplication(a.ekycId)}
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
                            <div className="flex items-start justify-between mb-5">
                                <div>
                                    <h2 className="text-2xl font-bold">{selected.fullName}</h2>
                                    <p className="text-[13px] text-muted">Customer #{selected.userId} · submitted {new Date(selected.submittedAt).toLocaleString("en-GB")}</p>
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
                                            <p className="text-[13px] text-muted mb-1.5">{d.label}</p>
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
                                    <div className="flex justify-end gap-3 mt-6">
                                        <button className="btn btn-danger" onClick={() => decide(selected.ekycId, "rejected")}>Reject</button>
                                        <button className="btn btn-primary" onClick={() => decide(selected.ekycId, "verified")}>Verify identity</button>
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
