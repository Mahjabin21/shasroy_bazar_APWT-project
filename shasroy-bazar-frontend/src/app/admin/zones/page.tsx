"use client"
import { useEffect, useState } from "react"
import axios from "axios"
import { API_URL, authHeader, getErrorMessage } from "@/lib/api"
import { Zone } from "@/lib/types"
import StatusBadge from "@/components/StatusBadge"
import Message from "@/components/Message"
import StatCard from "@/components/StatCard"
import Icon from "@/components/Icon"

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

    let [zones, setZones] = useState<Zone[]>([])
    let [reload, setReload] = useState<number>(0)

    // editingId 0 means the form creates a new zone
    let [editingId, setEditingId] = useState<number>(0)
    let [formData, setFormData] = useState<FormData>({ zoneName: "", boundaryDefinition: "" })
    let [errorData, setErrorData] = useState<ErrorData>({})

    let [success, setSuccess] = useState<string>("")
    let [error, setError] = useState<string>("")

    useEffect(() => {
        async function loadData() {
            try {
                const res = await axios.get<Zone[]>(API_URL + "/service-zones", authHeader())
                setZones(res.data)
            }
            catch (err) {
                setError(getErrorMessage(err))
            }
        }

        loadData()
    }, [reload])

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
        setSuccess("")
        setError("")

        const body = { zoneName: formData.zoneName.trim(), boundaryDefinition: formData.boundaryDefinition.trim() }

        try {
            if (editingId == 0) {
                await axios.post(API_URL + "/service-zones/create-service-zone", { ...body, zoneStatus: "active" }, authHeader())
                setSuccess("Zone " + body.zoneName + " created.")
            }
            else {
                await axios.patch(API_URL + "/service-zones/" + editingId, body, authHeader())
                setSuccess("Zone " + body.zoneName + " updated.")
            }

            setEditingId(0)
            setFormData({ zoneName: "", boundaryDefinition: "" })
            setReload(reload + 1)
        }
        catch (err) {
            setError(getErrorMessage(err))
        }
    }

    async function toggleStatus(z: Zone) {
        setSuccess("")
        setError("")

        const newStatus = (z.zoneStatus == "active") ? "inactive" : "active"

        try {
            await axios.patch(API_URL + "/service-zones/" + z.zoneId + "/status", { zoneStatus: newStatus }, authHeader())
            setSuccess(z.zoneName + " is now " + newStatus + ".")
            setReload(reload + 1)
        }
        catch (err) {
            setError(getErrorMessage(err))
        }
    }


    return (
        <div>
            <Message success={success} error={error} />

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
                                                <button className={(z.zoneStatus == "active") ? "btn btn-danger" : "btn btn-mint"} onClick={() => toggleStatus(z)}>
                                                    {(z.zoneStatus == "active") ? "Deactivate" : "Activate"}
                                                </button>
                                                <button className="btn-icon" aria-label={"Edit " + z.zoneName} title="Edit" onClick={() => {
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
                    {(zones.length == 0) ? (<p className="text-muted p-6">No zones yet.</p>) : (<></>)}
                </div>

                <form className="card p-6" onSubmit={(e) => {
                    e.preventDefault()

                    if (Validate()) {
                        sendData()
                    }

                }}>
                    <h2 className="text-xl font-bold mb-4">{(editingId == 0) ? "Add zone" : "Edit zone #" + editingId}</h2>

                    <label className="label">Zone name</label>
                    <input className="input w-full" type="text" placeholder="e.g. Mohammadpur" value={formData.zoneName} onChange={(e) => setFormData({ ...formData, zoneName: e.target.value })}></input>
                    <span className="error-text">{errorData.zoneName}</span>

                    <label className="label mt-4">Area covered</label>
                    <textarea className="input w-full" rows={3} placeholder="e.g. Dhanmondi R/A, Road 1-32" value={formData.boundaryDefinition} onChange={(e) => setFormData({ ...formData, boundaryDefinition: e.target.value })}></textarea>
                    <span className="error-text">{errorData.boundaryDefinition}</span>

                    <div className="flex gap-3 mt-5">
                        {
                            (editingId != 0) ? (
                                <button type="button" className="btn btn-white" onClick={() => { setEditingId(0); setFormData({ zoneName: "", boundaryDefinition: "" }) }}>Cancel</button>
                            ) : (<></>)
                        }
                        <input className="btn btn-primary" type="submit" value="Save zone"></input>
                    </div>
                </form>
            </div>
        </div>
    )
}
