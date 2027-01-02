"use client"

import { useEffect, useState } from "react"
import axios from "axios"
import Link from "next/link"
import { API_URL, authHeader, getErrorMessage, isNotFound } from "@/lib/api"
import { todayDate } from "@/lib/dates"
import { Advertisement, Organization } from "@/lib/types"
import StatusBadge from "@/components/StatusBadge"
import Message from "@/components/Message"
import ListState from "@/components/ListState"
import ConfirmModal from "@/components/ConfirmModal"
import SubmitButton from "@/components/SubmitButton"
import { useToast } from "@/components/Toast"
import useFetch from "@/hooks/useFetch"
import useSend from "@/hooks/useSend"

export type FormData = {
    campaign_name: string,
    content_url: string,
    start_date: string,
    end_date: string,
    budget: string,     // as typed: empty shows the example text
}

export type ErrorData =
    {
        campaign_name?: string,
        content_url?: string,
        start_date?: string,
        end_date?: string,
        budget?: string,
    }


export default function AdvertisementsPage() {

    const showToast = useToast()
    const { sending, error, send, clearError } = useSend()

    let [organization, setOrganization] = useState<Organization | null>(null)
    let [loading, setLoading] = useState<boolean>(true)
    let [loadError, setLoadError] = useState<string>("")
    let [reload, setReload] = useState<number>(0)

    const verified = (organization?.organization_status == "verified")
    const list = useFetch<Advertisement[]>((verified) ? "/advertisements/my" : null)
    const ads = list.data ?? []

    let [payMethod, setPayMethod] = useState<string>("bKash")
    // the campaign that the "pay" window asks about
    let [paying, setPaying] = useState<Advertisement | null>(null)

    let [formData, setFormData] = useState<FormData>({ campaign_name: "", content_url: "", start_date: "", end_date: "", budget: "" })
    let [errorData, setErrorData] = useState<ErrorData>({})

    useEffect(() => {
        async function loadData() {
            setLoading(true)
            setLoadError("")

            // not with useFetch, because here a 404 is an answer: no organisation yet
            try {
                const res = await axios.get<Organization>(API_URL + "/organizations/my", authHeader())
                setOrganization(res.data)
            }
            catch (err) {
                setOrganization(null)
                setLoadError((isNotFound(err)) ? "" : getErrorMessage(err))
            }

            setLoading(false)
        }

        loadData()
    }, [reload])

    const Validate = () => {

        const errorObj: ErrorData = {}
        const today = todayDate()

        if (formData.campaign_name.trim().length < 3) {
            errorObj.campaign_name = "Campaign name must be at least 3 characters"
        }

        if (!formData.content_url.startsWith("http://") && !formData.content_url.startsWith("https://")) {
            errorObj.content_url = "Enter a banner link starting with http:// or https://"
        }

        if (formData.start_date.length == 0) {
            errorObj.start_date = "Start date is required"
        }
        else if (formData.start_date < today) {
            errorObj.start_date = "Start date cannot be in the past"
        }

        if (formData.end_date.length == 0) {
            errorObj.end_date = "End date is required"
        }
        else if (formData.end_date <= formData.start_date) {
            errorObj.end_date = "End date must be after the start date"
        }

        const budget = Number(formData.budget)

        if (!Number.isInteger(budget) || budget < 1 || budget > 99999999) {
            errorObj.budget = "Budget must be a whole number of at least 1 taka"
        }

        setErrorData(errorObj)

        return Object.keys(errorObj).length === 0;
    }

    const sendData = async () => {
        clearError()

        if (!Validate()) {
            return
        }

        const ok = await send(() => axios.post(API_URL + "/advertisements/create-advertisement", {
            campaign_name: formData.campaign_name.trim(),
            content_url: formData.content_url.trim(),
            start_date: formData.start_date,
            end_date: formData.end_date,
            budget: Number(formData.budget),
        }, authHeader()))

        if (ok) {
            showToast("Campaign created. Pay the budget to send it for review.")
            setFormData({ campaign_name: "", content_url: "", start_date: "", end_date: "", budget: "" })
            list.reload()
        }
    }

    async function payForAd(ad: Advertisement) {
        const ok = await send(() => axios.post(API_URL + "/advertisements/" + ad.ad_id + "/simulate-payment", {
            payment_method: payMethod,
            simulation_result: "success",
            idempotency_ref: crypto.randomUUID(),
        }, authHeader()))

        if (ok) {
            setPaying(null)
            showToast(ad.campaign_name + " is paid. An administrator will review it.")
        }

        // also after an error: it may be paid already in another tab
        list.reload()
    }


    if (loading || loadError) {
        return (
            <div className="card max-w-2xl"><ListState loading={loading} error={loadError} count={0} emptyText="" onRetry={() => setReload(reload + 1)} /></div>
        )
    }

    if (!verified) {
        return (
            <p className="max-w-2xl bg-gold-tint border border-gold-line rounded-xl p-3">
                Only verified organisations can advertise. <Link href="/customer/organization" className="underline">
                    {(organization) ? "Check your organisation status" : "Register your organisation"}
                </Link> first.
            </p>
        )
    }

    return (
        <div>
            {
                (paying) ? (
                    <ConfirmModal title={"Pay for " + paying.campaign_name + "?"} text={"৳" + paying.budget + " with " + payMethod + ". The budget and dates cannot be changed after it."}
                        confirmText={"Pay ৳" + paying.budget} good sending={sending} error={error}
                        onConfirm={() => payForAd(paying)}
                        onClose={() => { setPaying(null); clearError() }} />
                ) : (<></>)
            }

            <p className="text-muted mb-6 break-words">Campaigns for {organization?.org_name}. A campaign is reviewed by an administrator after its budget is paid.</p>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                <form className="card p-5 sm:p-6 h-fit" onSubmit={(e) => { e.preventDefault(); sendData() }}>
                    <h2 className="text-xl font-bold mb-3">New campaign</h2>

                    <Message error={(paying) ? "" : error} />

                    <label className="label" htmlFor="campaign_name">Campaign name</label>
                    <input id="campaign_name" maxLength={100} className="input w-full" type="text" value={formData.campaign_name} onChange={(e) => {
                        setFormData({ ...formData, campaign_name: e.target.value })
                    }}></input>
                    <span className="error-text" role="alert">{errorData.campaign_name}</span>

                    <label className="label mt-3" htmlFor="content_url">Banner link</label>
                    <input id="content_url" maxLength={255} className="input w-full" type="text" placeholder="https://..." value={formData.content_url} onChange={(e) => {
                        setFormData({ ...formData, content_url: e.target.value })
                    }}></input>
                    <span className="error-text" role="alert">{errorData.content_url}</span>

                    <label className="label mt-3" htmlFor="start_date">Start date</label>
                    <input id="start_date" className="input w-full" type="date" value={formData.start_date} onChange={(e) => {
                        setFormData({ ...formData, start_date: e.target.value })
                    }}></input>
                    <span className="error-text" role="alert">{errorData.start_date}</span>

                    <label className="label mt-3" htmlFor="end_date">End date</label>
                    <input id="end_date" className="input w-full" type="date" value={formData.end_date} onChange={(e) => {
                        setFormData({ ...formData, end_date: e.target.value })
                    }}></input>
                    <span className="error-text" role="alert">{errorData.end_date}</span>

                    <label className="label mt-3" htmlFor="budget">Budget (৳)</label>
                    <input id="budget" className="input w-full" type="number" min="0" step="any" placeholder="e.g. 500" value={formData.budget} onChange={(e) => {
                        setFormData({ ...formData, budget: e.target.value })
                    }}></input>
                    <span className="error-text" role="alert">{errorData.budget}</span>

                    <div className="mt-4"><SubmitButton text="Create campaign" sending={sending} sendingText="Sending..." /></div>
                </form>

                <div className="lg:col-span-2">
                    <div className="flex flex-wrap items-center gap-2 mb-3">
                        <h2 className="text-xl font-bold mr-auto">My campaigns</h2>
                        <label className="text-sm" htmlFor="pay_method">Pay with</label>
                        <select id="pay_method" className="input" value={payMethod} onChange={(e) => setPayMethod(e.target.value)}>
                            <option>bKash</option>
                            <option>Nagad</option>
                            <option>Card</option>
                        </select>
                    </div>

                    <ListState loading={list.loading} error={list.error} count={ads.length} emptyText="No campaigns yet." onRetry={list.reload} />

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        {
                            ads.map((ad) => (
                                <div key={ad.ad_id} data-item={ad.ad_id} className="card p-5">
                                    <div className="flex justify-between items-start gap-3">
                                        <p className="font-bold min-w-0 break-words">{ad.campaign_name}</p>
                                        <StatusBadge status={ad.ad_status} />
                                    </div>
                                    <p className="text-sm text-muted">{ad.start_date.slice(0, 10)} to {ad.end_date.slice(0, 10)}</p>
                                    <p className="text-sm text-muted">Budget: ৳{ad.budget}</p>
                                    <a href={ad.content_url} target="_blank" rel="noopener noreferrer" className="link">View banner</a>
                                    {(ad.review_reason) ? (<p className="text-sm text-muted break-words">Review note: {ad.review_reason}</p>) : (<></>)}

                                    {
                                        (ad.ad_status == "pending_payment") ? (
                                            <div className="mt-2"><button className="btn btn-primary" disabled={sending} onClick={() => { clearError(); setPaying(ad) }}>Pay ৳{ad.budget}</button></div>
                                        ) : (<></>)
                                    }
                                </div>
                            ))
                        }
                    </div>
                </div>
            </div>
        </div>
    )
}
