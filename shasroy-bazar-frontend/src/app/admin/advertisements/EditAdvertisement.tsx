"use client"

import { useState } from "react"
import axios from "axios"
import { API_URL, authHeader } from "@/lib/api"
import { Advertisement } from "@/lib/types"
import Modal from "@/components/Modal"
import Message from "@/components/Message"
import SubmitButton from "@/components/SubmitButton"
import { useToast } from "@/components/Toast"
import useSend from "@/hooks/useSend"

export type FormData = {
    campaign_name: string,
    content_url: string,
    start_date: string,
    end_date: string,
    budget: string,
}

export type ErrorData = {
    campaign_name?: string,
    content_url?: string,
    end_date?: string,
    budget?: string,
}

interface EditAdvertisementProps {
    ad: Advertisement,
    onClose: () => void,    // also after saving: the page loads the list again
}


// The admin corrects a campaign. The backend keeps the dates and the budget as they are after the payment
export default function EditAdvertisement({ ad, onClose }: EditAdvertisementProps) {

    const showToast = useToast()
    const { sending, error, send, clearError } = useSend()

    const paid = (ad.ad_status != "pending_payment")

    let [formData, setFormData] = useState<FormData>({
        campaign_name: ad.campaign_name,
        content_url: ad.content_url,
        start_date: ad.start_date.slice(0, 10),
        end_date: ad.end_date.slice(0, 10),
        budget: String(Number(ad.budget)),
    })
    let [errorData, setErrorData] = useState<ErrorData>({})

    const Validate = () => {

        const errorObj: ErrorData = {}

        if (formData.campaign_name.trim().length < 3) {
            errorObj.campaign_name = "Campaign name must be at least 3 characters"
        }

        if (!/^https?:\/\//i.test(formData.content_url.trim())) {
            errorObj.content_url = "Enter a banner link starting with http:// or https://"
        }

        if (!paid) {
            if (formData.start_date == "" || formData.end_date == "") {
                errorObj.end_date = "Choose both dates"
            }
            else if (formData.end_date <= formData.start_date) {
                errorObj.end_date = "End date must be after the start date"
            }

            const budget = Number(formData.budget)

            if (!Number.isInteger(budget) || budget < 1 || budget > 99999999) {
                errorObj.budget = "Budget must be a whole number of at least 1 taka"
            }
        }

        setErrorData(errorObj)

        return Object.keys(errorObj).length === 0;
    }

    async function save() {
        clearError()

        if (!Validate()) {
            return
        }

        const text = { campaign_name: formData.campaign_name.trim(), content_url: formData.content_url.trim() }

        // after the payment the backend refuses these three, even when they did not change
        const body = (paid) ? text : { ...text, start_date: formData.start_date, end_date: formData.end_date, budget: Number(formData.budget) }

        const ok = await send(() => axios.patch(API_URL + "/advertisements/update-advertisement/" + ad.ad_id, body, authHeader()))

        if (ok) {
            showToast(text.campaign_name + " saved.")
            onClose()
        }
    }


    return (
        <Modal title="Edit advertisement" subtitle={ad.organization?.org_name} onClose={onClose}>
            <form className="mt-4" onSubmit={(e) => { e.preventDefault(); save() }}>
                <Message error={error} />

                <label className="label" htmlFor="edit_campaign_name">Campaign name</label>
                <input id="edit_campaign_name" className="input w-full" type="text" maxLength={100} value={formData.campaign_name} onChange={(e) => setFormData({ ...formData, campaign_name: e.target.value })}></input>
                <span className="error-text" role="alert">{errorData.campaign_name}</span>

                <label className="label mt-3" htmlFor="edit_content_url">Banner link</label>
                <input id="edit_content_url" className="input w-full" type="text" maxLength={255} value={formData.content_url} onChange={(e) => setFormData({ ...formData, content_url: e.target.value })}></input>
                <span className="error-text" role="alert">{errorData.content_url}</span>

                {
                    (paid) ? (
                        <p className="text-sm text-muted mt-3">{ad.start_date.slice(0, 10)} to {ad.end_date.slice(0, 10)}, Tk {ad.budget}. The dates and the budget cannot change after the payment.</p>
                    ) : (
                        <>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4">
                                <div>
                                    <label className="label mt-3" htmlFor="edit_start_date">Start date</label>
                                    <input id="edit_start_date" className="input w-full" type="date" value={formData.start_date} onChange={(e) => setFormData({ ...formData, start_date: e.target.value })}></input>
                                </div>
                                <div>
                                    <label className="label mt-3" htmlFor="edit_end_date">End date</label>
                                    <input id="edit_end_date" className="input w-full" type="date" value={formData.end_date} onChange={(e) => setFormData({ ...formData, end_date: e.target.value })}></input>
                                </div>
                            </div>
                            <span className="error-text" role="alert">{errorData.end_date}</span>

                            <label className="label mt-3" htmlFor="edit_budget">Budget (Tk)</label>
                            <input id="edit_budget" className="input w-full" type="number" min="0" step="any" value={formData.budget} onChange={(e) => setFormData({ ...formData, budget: e.target.value })}></input>
                            <span className="error-text" role="alert">{errorData.budget}</span>
                        </>
                    )
                }

                <div className="flex flex-wrap justify-end gap-3 mt-6">
                    <button type="button" className="btn btn-white" onClick={onClose}>Cancel</button>
                    <SubmitButton text="Save changes" sending={sending} />
                </div>
            </form>
        </Modal>
    )
}
