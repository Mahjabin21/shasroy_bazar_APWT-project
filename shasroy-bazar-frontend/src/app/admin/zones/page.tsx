"use client"
import { useState } from "react"
import axios from "axios"
import { API_URL, authHeader } from "@/lib/api"
import { Zone } from "@/lib/types"
import StatusBadge from "@/components/StatusBadge"
import Message from "@/components/Message"
import StatCard from "@/components/StatCard"
import Icon from "@/components/Icon"
import ListState from "@/components/ListState"
import SubmitButton from "@/components/SubmitButton"
import Modal from "@/components/Modal"
import { useToast } from "@/components/Toast"
import useFetch from "@/hooks/useFetch"
import useSend from "@/hooks/useSend"

export type FormData = {
    zoneName: string,
    boundaryDefinition: string,
}

export type ErrorData =
    {
        zoneName?: string,
        boundaryDefinition?: string,
    }


export default function AdminZonesPage() {

    const showToast = useToast()
    const { sending, error, send, clearError } = useSend()

    const list = useFetch<Zone[]>("/service-zones")
    const zones = list.data ?? []

    // the zone that is open in the details window, 0 means none
    let [viewId, setViewId] = useState<number>(0)
    const details = useFetch<Zone>((viewId != 0) ? "/service-zones/" + viewId : null)

    // editingId 0 means the form creates a new zone
    let [editingId, setEditingId] = useState<number>(0)
    let [formData, setFormData] = useState<FormData>({ zoneName: "", boundaryDefinition: "" })
    let [errorData, setErrorData] = useState<ErrorData>({})

    const Validate = () => {

        const errorObj: ErrorData = {}

        if (formData.zoneName.trim().length == 0) {
            errorObj.zoneName = "Zone name is required"
        }

        if (formData.boundaryDefinition.trim().length == 0) {
            errorObj.boundaryDefinition = "Describe the area this zone covers"
        }

        setErrorData(errorObj)

        return Object.keys(errorObj).length === 0;
    }

    const sendData = async () => {
        const body = { zoneName: formData.zoneName.trim(), boundaryDefinition: formData.boundaryDefinition.trim() }

        const ok = await send(() => (editingId == 0) ? (
            axios.post(API_URL + "/service-zones/create-service-zone", { ...body, zoneStatus: "active" }, authHeader())
        ) : (
            axios.patch(API_URL + "/service-zones/" + editingId, body, authHeader())
        ))

        if (ok) {
            showToast("Zone " + body.zoneName + ((editingId == 0) ? " created." : " updated."))
            setEditingId(0)
            setFormData({ zoneName: "", boundaryDefinition: "" })
            list.reload()
        }
    }

    async function toggleStatus(z: Zone) {
        const newStatus = (z.zoneStatus == "active") ? "inactive" : "active"

        const ok = await send(() => axios.patch(API_URL + "/service-zones/" + z.zoneId + "/status", { zoneStatus: newStatus }, authHeader()))

        if (ok) {
            showToast(z.zoneName + " is now " + newStatus + ".")
            list.reload()
        }
    }


    return (
        <div>
            <Message error={error} />

            {
                (viewId != 0) ? (
                    <Modal title={details.data?.zoneName ?? "Zone"} subtitle={"Zone #" + viewId} onClose={() => setViewId(0)}>
                        <ListState loading={details.loading} error={details.error} count={(details.data) ? 1 : 0} emptyText="" onRetry={details.reload} />
                        {
                            (details.data) ? (
                                <dl className="mt-4">
                                    <div className="flex justify-between gap-6 border-b border-line py-3"><dt className="text-muted">Status</dt><dd><StatusBadge status={details.data.zoneStatus} /></dd></div>
                                    <div className="flex justify-between gap-6 py-3"><dt className="text-muted">Area covered</dt><dd className="font-semibold text-right">{details.data.boundaryDefinition}</dd></div>
                                </dl>
                            ) : (<></>)
                        }
                        <div className="flex justify-end mt-6"><button className="btn btn-white" onClick={() => setViewId(0)}>Close</button></div>
                    </Modal>
                ) : (<></>)
            }

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-5 mb-6">
                <StatCard label="Active zones" value={zones.filter((z) => z.zoneStatus == "active").length} color="mint" />
                <StatCard label="Inactive zones" value={zones.filter((z) => z.zoneStatus != "active").length} color="gold" />
                <StatCard label="All zones" value={zones.length} />
            </div>

            <div className="grid grid-cols-1 xl:grid-cols-[1fr_560px] gap-6 items-start">
                <div className="table-box">
                    <h2 className="text-xl font-bold px-6 py-5">Zones in Dhaka</h2>
                    <table className="table">
                        <thead>
                            <tr><th>Zone</th><th>Area covered</th><th>Status</th><th>Action</th></tr>
                        </thead>
                        <tbody>
                            {
                                zones.map((z) => (
                                    <tr key={z.zoneId} className={(z.zoneId == editingId) ? "row-active" : ""}>
                                        <td className="font-semibold whitespace-nowrap">{z.zoneName}</td>
                                        <td className="text-muted">{z.boundaryDefinition}</td>
                                        <td><StatusBadge status={z.zoneStatus} /></td>
                                        <td>
                                            <span className="flex gap-2">
                                                <button className={(z.zoneStatus == "active") ? "btn btn-danger" : "btn btn-mint"} disabled={sending} onClick={() => toggleStatus(z)}>
                                                    {(z.zoneStatus == "active") ? "Deactivate" : "Activate"}
                                                </button>
                                                <button className="btn btn-white" onClick={() => setViewId(z.zoneId)}>View</button>
                                                <button className="btn-icon" aria-label={"Edit " + z.zoneName} title="Edit" onClick={() => {
                                                    clearError()
                                                    setErrorData({})
                                                    setEditingId(z.zoneId)
                                                    setFormData({ zoneName: z.zoneName, boundaryDefinition: z.boundaryDefinition })
                                                }}><Icon name="edit" size={18} /></button>
                                            </span>
                                        </td>
                                    </tr>
                                ))
                            }
                        </tbody>
                    </table>
                    <ListState loading={list.loading} error={list.error} count={zones.length} emptyText="No zones yet. Add the first one with the form." onRetry={list.reload} />
                </div>

                <form className="card p-6" onSubmit={(e) => {
                    e.preventDefault()

                    if (Validate()) {
                        sendData()
                    }

                }}>
                    <h2 className="text-xl font-bold mb-4">{(editingId == 0) ? "Add zone" : "Edit zone #" + editingId}</h2>

                    <label className="label" htmlFor="zoneName">Zone name</label>
                    <input id="zoneName" className="input w-full" type="text" placeholder="e.g. Mohammadpur" value={formData.zoneName} onChange={(e) => setFormData({ ...formData, zoneName: e.target.value })}></input>
                    <span className="error-text">{errorData.zoneName}</span>

                    <label className="label mt-4" htmlFor="boundaryDefinition">Area covered</label>
                    <textarea id="boundaryDefinition" className="input w-full" rows={3} placeholder="e.g. Dhanmondi R/A, Road 1-32" value={formData.boundaryDefinition} onChange={(e) => setFormData({ ...formData, boundaryDefinition: e.target.value })}></textarea>
                    <span className="error-text">{errorData.boundaryDefinition}</span>

                    <div className="flex gap-3 mt-5">
                        {
                            (editingId != 0) ? (
                                <button type="button" className="btn btn-white" onClick={() => { setEditingId(0); setFormData({ zoneName: "", boundaryDefinition: "" }) }}>Cancel</button>
                            ) : (<></>)
                        }
                        <SubmitButton text="Save zone" sending={sending} />
                    </div>
                </form>
            </div>
        </div>
    )
}
