"use client"
import { useEffect, useState } from "react"
import axios from "axios"
import Link from "next/link"
import { API_URL, authHeader, getErrorMessage, isNotFound } from "@/lib/api"
import { Organization } from "@/lib/types"
import StatusBadge from "@/components/StatusBadge"
import Message from "@/components/Message"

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

    let [organization, setOrganization] = useState<Organization | null>(null)
    let [loaded, setLoaded] = useState<boolean>(false)
    let [reload, setReload] = useState<number>(0)

    let [formData, setFormData] = useState<FormData>({ org_name: "", contact_person: "", contact_phone: "" })
    let [errorData, setErrorData] = useState<ErrorData>({})
    let [success, setSuccess] = useState<string>("")
    let [error, setError] = useState<string>("")
    let [sending, setSending] = useState<boolean>(false)

    useEffect(() => {
        async function loadData() {
            try {
                const res = await axios.get<Organization>(API_URL + "/organizations/my", authHeader())
                setOrganization(res.data)
            }
            catch (err) {
                if (isNotFound(err)) {
                    setOrganization(null)
                }
                else {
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

        if (formData.org_name.trim().length < 3) {
            errorObj.org_name = "Organization name must be at least 3 characters"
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
        setSuccess("")
        setError("")
        setSending(true)

        try {
            await axios.post(API_URL + "/organizations/create-organization", {
                org_name: formData.org_name.trim(),
                contact_person: formData.contact_person.trim(),
                contact_phone: formData.contact_phone,
            }, authHeader())

            setSuccess("Application submitted. An administrator will verify your organization.")
            setReload(reload + 1)
        }
        catch (err) {
            setError(getErrorMessage(err))
        }
        finally {
            setSending(false)
        }
    }


    return (
        <div className="max-w-2xl">
            <Message success={success} error={error} />

            {
                (!loaded) ? (<p>Loading...</p>) : (organization) ? (
                    <div className="card p-6">
                        <div className="flex justify-between items-center mb-2">
                            <p className="text-lg font-semibold">{organization.org_name}</p>
                            <StatusBadge status={organization.organization_status} />
                        </div>
                        <p className="text-sm">Contact: {organization.contact_person} · {organization.contact_phone}</p>
                        {(organization.verified_at) ? (<p className="text-sm text-muted">Verified on {new Date(organization.verified_at).toLocaleDateString()}</p>) : (<></>)}
                        {(organization.rejection_reason) ? (<p className="text-sm text-danger">Rejected: {organization.rejection_reason}</p>) : (<></>)}

                        {
                            (organization.organization_status == "verified") ? (
                                <p className="mt-3"><Link href="/customer/advertisements" className="link">Create an advertising campaign →</Link></p>
                            ) : (organization.organization_status == "pending") ? (
                                <p className="text-sm text-muted mt-3">Waiting for an administrator to verify your organization.</p>
                            ) : (<></>)
                        }
                    </div>
                ) : (
                    <form className="card p-6" onSubmit={(e) => {
                        e.preventDefault()

                        if (!sending && Validate()) {
                            sendData()
                        }

                    }}>
                        <h2 className="text-xl font-bold mb-3">Apply for an organisation account</h2>

                        <label className="label">Organisation name</label>
                        <input className="input w-full" type="text" value={formData.org_name} onChange={(e) => {
                            setFormData({ ...formData, org_name: e.target.value })
                        }}></input>
                        <span className="error-text">
                            {(errorData.org_name) ? (<p>{errorData.org_name}</p>) : (<p></p>)}
                        </span>

                        <label className="label mt-3">Contact person</label>
                        <input className="input w-full" type="text" value={formData.contact_person} onChange={(e) => {
                            setFormData({ ...formData, contact_person: e.target.value })
                        }}></input>
                        <span className="error-text">
                            {(errorData.contact_person) ? (<p>{errorData.contact_person}</p>) : (<p></p>)}
                        </span>

                        <label className="label mt-3">Contact phone</label>
                        <input className="input w-full" type="text" placeholder="01XXXXXXXXX" value={formData.contact_phone} onChange={(e) => {
                            setFormData({ ...formData, contact_phone: e.target.value })
                        }}></input>
                        <span className="error-text">
                            {(errorData.contact_phone) ? (<p>{errorData.contact_phone}</p>) : (<p></p>)}
                        </span>

                        <input className="btn btn-primary mt-4" type="submit" disabled={sending} value={(sending) ? "Sending..." : "Submit application"}></input>
                    </form>
                )
            }
        </div>
    )
}
