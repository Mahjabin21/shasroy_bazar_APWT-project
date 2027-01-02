"use client"

import { useState } from "react"
import axios from "axios"
import { API_URL, authHeader } from "@/lib/api"
import { Organization } from "@/lib/types"
import Modal from "@/components/Modal"
import Message from "@/components/Message"
import SubmitButton from "@/components/SubmitButton"
import { useToast } from "@/components/Toast"
import useSend from "@/hooks/useSend"

export type FormData = {
    org_name: string,
    contact_person: string,
    contact_phone: string,
}

export type ErrorData = {
    org_name?: string,
    contact_person?: string,
    contact_phone?: string,
}

interface EditOrganizationProps {
    organization: Organization,
    onClose: () => void,    // also after saving: the page loads the list again
}


// The admin corrects the name or the contact of an organisation. Its status does not change here
export default function EditOrganization({ organization, onClose }: EditOrganizationProps) {

    const showToast = useToast()
    const { sending, error, send, clearError } = useSend()

    let [formData, setFormData] = useState<FormData>({
        org_name: organization.org_name,
        contact_person: organization.contact_person,
        contact_phone: organization.contact_phone,
    })
    let [errorData, setErrorData] = useState<ErrorData>({})

    const Validate = () => {

        const errorObj: ErrorData = {}

        if (formData.org_name.trim().length < 3) {
            errorObj.org_name = "Organisation name must be at least 3 characters"
        }

        if (formData.contact_person.trim().length < 3) {
            errorObj.contact_person = "Contact person must be at least 3 characters"
        }

        if (!/^01\d{9}$/.test(formData.contact_phone.trim())) {
            errorObj.contact_phone = "Enter an 11-digit Bangladeshi number starting with 01"
        }

        setErrorData(errorObj)

        return Object.keys(errorObj).length === 0;
    }

    async function save() {
        clearError()

        if (!Validate()) {
            return
        }

        const ok = await send(() => axios.patch(API_URL + "/organizations/update-organization/" + organization.org_id, {
            org_name: formData.org_name.trim(),
            contact_person: formData.contact_person.trim(),
            contact_phone: formData.contact_phone.trim(),
        }, authHeader()))

        if (ok) {
            showToast(formData.org_name.trim() + " saved.")
            onClose()
        }
    }


    return (
        <Modal title="Edit organisation" subtitle={"Organisation ID #" + organization.org_id} onClose={onClose}>
            <form className="mt-4" onSubmit={(e) => { e.preventDefault(); save() }}>
                <Message error={error} />

                <label className="label" htmlFor="edit_org_name">Organisation name</label>
                <input id="edit_org_name" className="input w-full" type="text" maxLength={100} value={formData.org_name} onChange={(e) => setFormData({ ...formData, org_name: e.target.value })}></input>
                <span className="error-text" role="alert">{errorData.org_name}</span>

                <label className="label mt-3" htmlFor="edit_contact_person">Contact person</label>
                <input id="edit_contact_person" className="input w-full" type="text" maxLength={100} value={formData.contact_person} onChange={(e) => setFormData({ ...formData, contact_person: e.target.value })}></input>
                <span className="error-text" role="alert">{errorData.contact_person}</span>

                <label className="label mt-3" htmlFor="edit_contact_phone">Contact phone</label>
                <input id="edit_contact_phone" className="input w-full" type="text" maxLength={20} value={formData.contact_phone} onChange={(e) => setFormData({ ...formData, contact_phone: e.target.value })}></input>
                <span className="error-text" role="alert">{errorData.contact_phone}</span>

                <div className="flex flex-wrap justify-end gap-3 mt-6">
                    <button type="button" className="btn btn-white" onClick={onClose}>Cancel</button>
                    <SubmitButton text="Save changes" sending={sending} />
                </div>
            </form>
        </Modal>
    )
}
