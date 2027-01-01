"use client"
import { useEffect, useState } from "react"
import axios from "axios"
import { API_URL, authHeader, getErrorMessage } from "@/lib/api"
import Message from "@/components/Message"

export type RemovalRecord = {
    removalId: number,
    product: { listingId: number, productName: string },
    recordedExpiryDate: string,
    thresholdDays: number,
    removalTimestamp: string,
}


export default function AdminExpiryPage() {

    let [threshold, setThreshold] = useState<string>("7")
    let [removals, setRemovals] = useState<RemovalRecord[]>([])
    let [reload, setReload] = useState<number>(0)
    let [success, setSuccess] = useState<string>("")
    let [error, setError] = useState<string>("")
    let [sending, setSending] = useState<boolean>(false)

    useEffect(() => {
        async function loadData() {
            try {
                const s = await axios.get<{ thresholdDays: number }>(API_URL + "/expiry/settings", authHeader())
                setThreshold(String(s.data.thresholdDays))

                const r = await axios.get<RemovalRecord[]>(API_URL + "/expiry/removals", authHeader())
                setRemovals(r.data)
            }
            catch (err) {
                setError(getErrorMessage(err))
            }
        }

        loadData()
    }, [reload])

    async function saveThreshold() {
        setSuccess("")
        setError("")

        const days = Number(threshold)

        if (!Number.isInteger(days) || days < 1 || days > 365) {
            setError("Threshold must be a whole number of days between 1 and 365.")
            return
        }
        setSending(true)

        try {
            await axios.patch(API_URL + "/expiry/settings", { thresholdDays: days }, authHeader())
            setSuccess("Threshold saved. Products expiring within " + days + " days are removed automatically.")
            setReload(reload + 1)
        }
        catch (err) {
            setError(getErrorMessage(err))
        }
        finally {
            setSending(false)
        }
    }

    async function runCheck() {
        setSuccess("")
        setError("")
        setSending(true)

        try {
            const res = await axios.post<{ checkedCount: number, removedCount: number }>(API_URL + "/expiry/check", {}, authHeader())
            setSuccess("Checked " + res.data.checkedCount + " listings, removed " + res.data.removedCount + ".")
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
        <div>
            <p className="text-muted mb-6">The system checks listings every day and removes products that are too close to expiry. You can also run the check now.</p>

            <Message success={success} error={error} />

            <div className="flex flex-wrap items-center gap-3 card p-4 mb-6">
                <span className="font-semibold">Remove products with</span>
                <input className="input w-24" type="number" min="1" max="365" value={threshold} onChange={(e) => setThreshold(e.target.value)}></input>
                <span className="font-semibold">days or less before expiry</span>
                <button className="btn btn-primary" disabled={sending} onClick={saveThreshold}>Save</button>
                <button className="btn btn-mint ml-auto" disabled={sending} onClick={runCheck}>Run expiry check now</button>
            </div>

            <h2 className="text-xl font-bold mb-3">Removal records ({removals.length})</h2>
            {
                (removals.length == 0) ? (<p className="text-muted">No products have been removed for expiry.</p>) : (
                    <div className="table-box">
                        <table className="table">
                            <thead>
                                <tr><th>Record</th><th>Product</th><th>Expiry date on product</th><th>Threshold used</th><th>Removed at</th></tr>
                            </thead>
                            <tbody>
                                {
                                    removals.map((r) => (
                                        <tr key={r.removalId}>
                                            <td>#{r.removalId}</td>
                                            <td className="font-semibold">{r.product.productName} <span className="text-muted font-normal">#{r.product.listingId}</span></td>
                                            <td>{r.recordedExpiryDate}</td>
                                            <td>{r.thresholdDays} days</td>
                                            <td>{new Date(r.removalTimestamp).toLocaleString()}</td>
                                        </tr>
                                    ))
                                }
                            </tbody>
                        </table>
                    </div>
                )
            }
        </div>
    )
}
