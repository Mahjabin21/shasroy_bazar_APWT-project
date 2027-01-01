"use client"
import { useEffect, useState } from "react"
import axios from "axios"
import Link from "next/link"
import { API_URL, authHeader, getErrorMessage, isNotFound } from "@/lib/api"
import { Advertisement, Organization } from "@/lib/types"
import StatusBadge from "@/components/StatusBadge"
import Message from "@/components/Message"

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

    let [organization, setOrganization] = useState<Organization | null>(null)
    let [ads, setAds] = useState<Advertisement[]>([])
    let [loaded, setLoaded] = useState<boolean>(false)
    let [reload, setReload] = useState<number>(0)
    let [payMethod, setPayMethod] = useState<string>("bKash")

    let [formData, setFormData] = useState<FormData>({ campaign_name: "", content_url: "", start_date: "", end_date: "", budget: "" })
    let [errorData, setErrorData] = useState<ErrorData>({})
    let [success, setSuccess] = useState<string>("")
    let [error, setError] = useState<string>("")
    let [sending, setSending] = useState<boolean>(false)

    useEffect(() => {
        async function loadData() {
            try {
                const org = await axios.get<Organization>(API_URL + "/organizations/my", authHeader())
                setOrganization(org.data)

                if (org.data.organization_status == "verified") {
                    const res = await axios.get<Advertisement[]>(API_URL + "/advertisements/my", authHeader())
                    setAds(res.data)
                }
            }
            catch (err) {
                if (!isNotFound(err)) {
                    setError(getErrorMessage(err))
                }
            }
            finally {
                setLoaded(true)
            }
        }

        loadData()
    }, [reload])

    const Validate = () => {

        const errorObj: ErrorData = {}
        const today = new Date().toISOString().slice(0, 10)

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
        setSuccess("")
        setError("")
        setSending(true)

        try {
            await axios.post(API_URL + "/advertisements/create-advertisement", {
                campaign_name: formData.campaign_name.trim(),
                content_url: formData.content_url,
                start_date: formData.start_date,
                end_date: formData.end_date,
                budget: Number(formData.budget),
            }, authHeader())

            setSuccess("Campaign created. Pay the budget to send it for review.")
            setFormData({ campaign_name: "", content_url: "", start_date: "", end_date: "", budget: "" })
            setReload(reload + 1)
        }
        catch (err) {
            setError(getErrorMessage(err))
        }
        finally {
            setSending(false)
        }
    }

    async function payForAd(adId: number) {
        // a second click would try to pay the same campaign again
        if (sending) {
            return
        }

        setSuccess("")
        setError("")
        setSending(true)

        try {
            const res = await axios.post<{ message: string }>(API_URL + "/advertisements/" + adId + "/simulate-payment", {
                payment_method: payMethod,
                simulation_result: "success",
                idempotency_ref: crypto.randomUUID(),
            }, authHeader())

            setSuccess(res.data.message)
            setReload(reload + 1)
        }
        catch (err) {
            setError(getErrorMessage(err))
        }
        finally {
            setSending(false)
        }
    }


    if (loaded && (organization == null || organization.organization_status != "verified")) {
        return (
            <div className="max-w-2xl">
                <Message error={error} />
                <p className="bg-gold-tint border border-gold-line rounded-xl p-3">
                    Only verified organisations can advertise. <Link href="/customer/organization" className="underline">
                        {(organization) ? "Check your organisation status" : "Register your organisation"}
                    </Link> first.
                </p>
            </div>
        )
    }

    return (
        <div>
            <p className="text-muted mb-6">Campaigns for {organization?.org_name}. A campaign is reviewed by an administrator after its budget is paid.</p>

            <Message success={success} error={error} />

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                <form className="card p-6 h-fit" onSubmit={(e) => {
                    e.preventDefault()

                    if (!sending && Validate()) {
                        sendData()
                    }

                }}>
                    <h2 className="text-xl font-bold mb-3">New campaign</h2>

                    <label className="label">Campaign name</label>
                    <input className="input w-full" type="text" value={formData.campaign_name} onChange={(e) => {
                        setFormData({ ...formData, campaign_name: e.target.value })
                    }}></input>
                    <span className="error-text">
                        {(errorData.campaign_name) ? (<p>{errorData.campaign_name}</p>) : (<p></p>)}
                    </span>

                    <label className="label mt-3">Banner link</label>
                    <input className="input w-full" type="text" placeholder="https://..." value={formData.content_url} onChange={(e) => {
                        setFormData({ ...formData, content_url: e.target.value })
                    }}></input>
                    <span className="error-text">
                        {(errorData.content_url) ? (<p>{errorData.content_url}</p>) : (<p></p>)}
                    </span>

                    <label className="label mt-3">Start date</label>
                    <input className="input w-full" type="date" value={formData.start_date} onChange={(e) => {
                        setFormData({ ...formData, start_date: e.target.value })
                    }}></input>
                    <span className="error-text">
                        {(errorData.start_date) ? (<p>{errorData.start_date}</p>) : (<p></p>)}
                    </span>

                    <label className="label mt-3">End date</label>
                    <input className="input w-full" type="date" value={formData.end_date} onChange={(e) => {
                        setFormData({ ...formData, end_date: e.target.value })
                    }}></input>
                    <span className="error-text">
                        {(errorData.end_date) ? (<p>{errorData.end_date}</p>) : (<p></p>)}
                    </span>

                    <label className="label mt-3">Budget (৳)</label>
                    <input className="input w-full" type="number" min="0" step="any" placeholder="e.g. 500" value={formData.budget} onChange={(e) => {
                        setFormData({ ...formData, budget: e.target.value })
                    }}></input>
                    <span className="error-text">
                        {(errorData.budget) ? (<p>{errorData.budget}</p>) : (<p></p>)}
                    </span>

                    <input className="btn btn-primary mt-4" type="submit" disabled={sending} value={(sending) ? "Sending..." : "Create campaign"}></input>
                </form>

                <div className="lg:col-span-2">
                    <div className="flex items-center gap-2 mb-3">
                        <h2 className="text-xl font-bold">My campaigns</h2>
                        <span className="ml-auto text-sm">Pay with</span>
                        <select className="input" value={payMethod} onChange={(e) => setPayMethod(e.target.value)}>
                            <option>bKash</option>
                            <option>Nagad</option>
                            <option>Card</option>
                        </select>
                    </div>

                    {
                        (ads.length == 0) ? (<p className="text-muted">No campaigns yet.</p>) : (
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                {
                                    ads.map((ad) => (
                                        <div key={ad.ad_id} data-item={ad.ad_id} className="card p-5">
                                            <div className="flex justify-between items-center">
                                                <p className="font-bold">{ad.campaign_name}</p>
                                                <StatusBadge status={ad.ad_status} />
                                            </div>
                                            <p className="text-sm text-muted">{ad.start_date.slice(0, 10)} to {ad.end_date.slice(0, 10)}</p>
                                            <p className="text-sm text-muted">Budget: ৳{ad.budget}</p>
                                            <a href={ad.content_url} target="_blank" rel="noopener noreferrer" className="link">View banner</a>
                                            {(ad.review_reason) ? (<p className="text-sm text-muted">Review note: {ad.review_reason}</p>) : (<></>)}

                                            {
                                                (ad.ad_status == "pending_payment") ? (
                                                    <button className="btn btn-primary mt-2" disabled={sending} onClick={() => payForAd(ad.ad_id)}>
                                                        Pay ৳{ad.budget}
                                                    </button>
                                                ) : (<></>)
                                            }
                                        </div>
                                    ))
                                }
                            </div>
                        )
                    }
                </div>
            </div>
        </div>
    )
}
