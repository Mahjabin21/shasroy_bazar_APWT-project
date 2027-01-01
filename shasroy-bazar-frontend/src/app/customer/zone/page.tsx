"use client"

import { useState } from "react"
import axios from "axios"
import Link from "next/link"
import { API_URL, authHeader } from "@/lib/api"
import useFetch from "@/hooks/useFetch"
import useSend from "@/hooks/useSend"
import { useToast } from "@/components/Toast"
import ListState from "@/components/ListState"
import Message from "@/components/Message"
import Icon from "@/components/Icon"

export type ZoneOption = {
    zoneId: number,
    zoneName: string,
    boundaryDefinition: string,
}


type SelectedZone = {
    zoneId: number,
    zoneName: string,
    zoneStatus: string,
}


export default function ZonePage() {

    const showToast = useToast()
    const { sending, error, send } = useSend()

    const list = useFetch<{ zones: ZoneOption[] }>("/users/zones")
    const selection = useFetch<{ selectedZone: SelectedZone | null }>("/users/selected-zone")

    let [pickedId, setPickedId] = useState<number>(0)
    let [search, setSearch] = useState<string>("")

    const zones = list.data?.zones ?? []
    const mine = selection.data?.selectedZone
    const selectedId = (mine?.zoneStatus == "active") ? mine.zoneId : 0
    const closedZone = (mine && mine.zoneStatus != "active") ? mine.zoneName : ""

    async function selectZone(zoneId: number, zoneName: string) {
        const ok = await send(() => axios.patch(API_URL + "/users/select-zone", { zoneId: zoneId }, authHeader()))

        if (ok) {
            showToast("Your zone is now " + zoneName + ". Products and bundles will be shown for this zone.")
            selection.reload()
            window.dispatchEvent(new Event("shop-updated"))
        }
    }

    const shown = zones.filter((z) => (z.zoneName + " " + z.boundaryDefinition).toLowerCase().includes(search.trim().toLowerCase()))
    const chosenId = (pickedId == 0) ? selectedId : pickedId
    const chosen = zones.find((z) => z.zoneId == chosenId)


    return (
        <div>
            <Message error={error || selection.error} />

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
                        <input className="input w-full my-4" type="text" aria-label="Search zones" placeholder="Search for an area or service zone..." value={search} onChange={(e) => setSearch(e.target.value)}></input>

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
                        <ListState loading={list.loading} error={list.error} count={shown.length} emptyText={(zones.length == 0) ? "No zone is open yet." : "No zone matches your search."} onRetry={list.reload} />
                        {(shown.length > 0) ? (<p className="text-[13px] text-muted">{shown.length} available zones</p>) : (<></>)}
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
                        <button className="btn btn-primary w-full" disabled={sending || !chosen || chosenId == selectedId} onClick={() => { if (chosen) selectZone(chosen.zoneId, chosen.zoneName) }}>
                            {(sending) ? "Saving..." : (chosenId != 0 && chosenId == selectedId) ? "This is your zone" : "Confirm zone"}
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
