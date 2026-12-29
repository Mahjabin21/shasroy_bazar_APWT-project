"use client"

import { useEffect, useState } from "react"
import axios from "axios"
import Link from "next/link"
import { API_URL, authHeader, getErrorMessage } from "@/lib/api"
import Message from "@/components/Message"
import Icon from "@/components/Icon"

export type ZoneOption = {
    zoneId: number,
    zoneName: string,
    boundaryDefinition: string,
}


export default function ZonePage() {

    let [zones, setZones] = useState<ZoneOption[]>([])
    let [selectedId, setSelectedId] = useState<number>(0)
    let [closedZone, setClosedZone] = useState<string>("")
    let [pickedId, setPickedId] = useState<number>(0)
    let [search, setSearch] = useState<string>("")
    let [reload, setReload] = useState<number>(0)
    let [success, setSuccess] = useState<string>("")
    let [error, setError] = useState<string>("")

    useEffect(() => {
        async function loadData() {
            try {
                const res = await axios.get<{ zones: ZoneOption[] }>(API_URL + "/users/zones", authHeader())
                setZones(res.data.zones)

                const sel = await axios.get<{ selectedZone: { zoneId: number, zoneName: string, zoneStatus: string } | null }>(API_URL + "/users/selected-zone", authHeader())
                const zone = sel.data.selectedZone
                const open = zone?.zoneStatus == "active"
                setSelectedId((zone && open) ? zone.zoneId : 0)
                setClosedZone((zone && !open) ? zone.zoneName : "")
            }
            catch (err) {
                setError(getErrorMessage(err))
            }
        }

        loadData()
    }, [reload])

    async function selectZone(zoneId: number) {
        setSuccess("")
        setError("")

        try {
            const res = await axios.patch<{ zoneName: string }>(API_URL + "/users/select-zone", { zoneId: zoneId }, authHeader())
            setSuccess("Your zone is now " + res.data.zoneName + ". Products and bundles will be shown for this zone.")
            setReload(reload + 1)
            window.dispatchEvent(new Event("shop-updated"))
        }
        catch (err) {
            setError(getErrorMessage(err))
        }
    }

    const shown = zones.filter((z) => (z.zoneName + " " + z.boundaryDefinition).toLowerCase().includes(search.trim().toLowerCase()))
    const chosenId = (pickedId == 0) ? selectedId : pickedId
    const chosen = zones.find((z) => z.zoneId == chosenId)


    return (
        <div>
            <Message success={success} error={error} />

            {
                (closedZone) ? (
                    <div className="bg-gold-tint border border-gold-line rounded-xl p-4 mb-5" role="status">
                        <p className="font-semibold">Your zone {closedZone} is closed now</p>
                        <p>Choose another zone below to see products and place orders. Your old orders are still in My orders.</p>
                    </div>
                ) : (<></>)
            }

            <div className="grid grid-cols-1 xl:grid-cols-[1fr_420px] gap-5 items-start">
                <div className="flex flex-col gap-5">
                    <div className="card p-5">
                        <h2 className="text-lg font-bold">Available service zones</h2>
                        <p className="text-[13px] text-muted">Select the zone where you want to shop.</p>
                        <input className="input w-full my-4" type="text" placeholder="Search for an area or service zone..." value={search} onChange={(e) => setSearch(e.target.value)}></input>

                        {
                            shown.map((z) => (
                                <button key={z.zoneId} aria-pressed={z.zoneId == chosenId} onClick={() => setPickedId(z.zoneId)}
                                    className={(z.zoneId == chosenId)
                                        ? "w-full flex items-center gap-3 text-left rounded-[10px] border border-primary bg-mint-soft p-4 mb-3 cursor-pointer"
                                        : "w-full flex items-center gap-3 text-left rounded-[10px] border border-line p-4 mb-3 hover:border-primary cursor-pointer"}>
                                    <span className="text-primary"><Icon name="pin" /></span>
                                    <span>
                                        <span className="block font-bold">{z.zoneName}</span>
                                        <span className="block text-[13px] text-muted">{z.boundaryDefinition}</span>
                                    </span>
                                    {(z.zoneId == chosenId) ? (<span className="ml-auto text-primary"><Icon name="check" /></span>) : (<></>)}
                                </button>
                            ))
                        }
                        <p className="text-[13px] text-muted">{shown.length} available zones</p>
                    </div>

                    <div className="card p-5">
                        <h2 className="text-lg font-bold">Can&apos;t find your area?</h2>
                        <p className="text-[13px] text-muted">Shopping may not be available there yet. Choose another zone or contact customer support.</p>
                        <Link href="/complaints" className="link inline-block mt-3">Contact support →</Link>
                    </div>
                </div>

                <div className="flex flex-col gap-5">
                    <div className="card p-5">
                        <h2 className="text-lg font-bold">Your selected zone</h2>
                        <div className="rounded-[10px] bg-mint p-4 my-3">
                            <p className="text-[13px] text-muted">CURRENT SELECTION</p>
                            <p className="text-[22px] font-bold text-primary">{chosen?.zoneName ?? "None yet"}</p>
                        </div>
                        <ul className="text-[13px] leading-8 mb-3">
                            <li>✓ Browse products available in your selected zone.</li>
                            <li>✓ Shop from verified local merchants.</li>
                            <li>✓ Collect your order from the store.</li>
                        </ul>
                        <button className="btn btn-primary w-full" disabled={chosenId == 0 || chosenId == selectedId} onClick={() => selectZone(chosenId)}>
                            {(chosenId != 0 && chosenId == selectedId) ? "This is your zone" : "Confirm zone"}
                        </button>
                    </div>

                    <div className="card p-5">
                        <h2 className="text-lg font-bold mb-2">How service zones work</h2>
                        <ol className="list-decimal ml-4 text-[13px] leading-8">
                            <li>Choose an available area.</li>
                            <li>Browse products and stores in that area.</li>
                            <li>Pay online and collect your order at the store.</li>
                        </ol>
                    </div>
                </div>
            </div>
        </div>
    )
}
