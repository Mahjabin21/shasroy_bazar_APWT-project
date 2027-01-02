"use client"

import { useEffect, useState } from "react"
import axios from "axios"
import Link from "next/link"
import { API_URL, authHeader, getErrorMessage, isNotFound } from "@/lib/api"
import { Organization } from "@/lib/types"
import StatusBadge from "@/components/StatusBadge"
import Message from "@/components/Message"
import ListState from "@/components/ListState"
import SubmitButton from "@/components/SubmitButton"
import { useToast } from "@/components/Toast"
import useSend from "@/hooks/useSend"

export type FormData = {
    org_name: string,
    contact_person: string,
    contact_phone: string,
}

export type ErrorData =
    {
        org_name?: string,
        contact_person?: string,
        contact_phone?: string,
    }


export default function OrganizationPage() {

    const showToast = useToast()
    const { sending, error, send, clearError } = useSend()

    let [organization, setOrganization] = useState<Organization | null>(null)
    let [loading, setLoading] = useState<boolean>(true)
    let [loadError, setLoadError] = useState<string>("")
    let [reload, setReload] = useState<number>(0)

    let [formData, setFormData] = useState<FormData>({ org_name: "", contact_person: "", contact_phone: "" })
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

        if (formData.org_name.trim().length < 3) {
            errorObj.org_name = "Organisation name must be at least 3 characters"
        }

        if (formData.contact_person.trim().length < 3) {
            errorObj.contact_person = "Contact person must be at least 3 characters"
        }

        if (!/^01\d{9}$/.test(formData.contact_phone)) {
            errorObj.contact_phone = "Enter an 11-digit Bangladeshi number starting with 01"
        }

        setErrorData(errorObj)

        return Object.keys(errorObj).length === 0;
    }

    const sendData = async () => {
        clearError()

        if (!Validate()) {
            return
        }

        const ok = await send(() => axios.post(API_URL + "/organizations/create-organization", {
            org_name: formData.org_name.trim(),
            contact_person: formData.contact_person.trim(),
            contact_phone: formData.contact_phone,
        }, authHeader()))

        if (ok) {
            showToast("Application submitted. An administrator will verify your organisation.")
            setReload(reload + 1)
        }
    }


    return (
        <div className="max-w-2xl">
            {
                (loading || loadError) ? (
                    <div className="card"><ListState loading={loading} error={loadError} count={0} emptyText="" onRetry={() => setReload(reload + 1)} /></div>
                ) : (organization) ? (
                    <div className="card p-5 sm:p-6">
                        <div className="flex justify-between items-start gap-3 mb-2">
                            <p className="text-lg font-semibold min-w-0 break-words">{organization.org_name}</p>
                            <StatusBadge status={organization.organization_status} />
                        </div>
                        <p className="text-sm break-words">Contact: {organization.contact_person} · {organization.contact_phone}</p>
                        {(organization.verified_at) ? (<p className="text-sm text-muted">Verified on {new Date(organization.verified_at).toLocaleDateString()}</p>) : (<></>)}
                        {(organization.rejection_reason) ? (<p className="text-sm text-danger break-words">Rejected: {organization.rejection_reason}</p>) : (<></>)}

                        {
                            (organization.organization_status == "verified") ? (
                                <p className="mt-3"><Link href="/customer/advertisements" className="link">Create an advertising campaign →</Link></p>
                            ) : (organization.organization_status == "pending") ? (
                                <p className="text-sm text-muted mt-3">Waiting for an administrator to verify your organisation.</p>
                            ) : (<></>)
                        }
                    </div>
                ) : (
                    <form className="card p-5 sm:p-6" onSubmit={(e) => { e.preventDefault(); sendData() }}>
                        <h2 className="text-xl font-bold mb-3">Apply for an organisation account</h2>

                        <Message error={error} />

                        <label className="label" htmlFor="org_name">Organisation name</label>
                        <input id="org_name" maxLength={100} className="input w-full" type="text" value={formData.org_name} onChange={(e) => {
                            setFormData({ ...formData, org_name: e.target.value })
                        }}></input>
                        <span className="error-text" role="alert">{errorData.org_name}</span>

                        <label className="label mt-3" htmlFor="contact_person">Contact person</label>
                        <input id="contact_person" maxLength={100} className="input w-full" type="text" value={formData.contact_person} onChange={(e) => {
                            setFormData({ ...formData, contact_person: e.target.value })
                        }}></input>
                        <span className="error-text" role="alert">{errorData.contact_person}</span>

                        <label className="label mt-3" htmlFor="contact_phone">Contact phone</label>
                        <input id="contact_phone" maxLength={11} className="input w-full" type="text" placeholder="01XXXXXXXXX" value={formData.contact_phone} onChange={(e) => {
                            setFormData({ ...formData, contact_phone: e.target.value })
                        }}></input>
                        <span className="error-text" role="alert">{errorData.contact_phone}</span>

                        <div className="mt-4"><SubmitButton text="Submit application" sending={sending} sendingText="Sending..." /></div>
                    </form>
                )
            }
        </div>
    )
}
