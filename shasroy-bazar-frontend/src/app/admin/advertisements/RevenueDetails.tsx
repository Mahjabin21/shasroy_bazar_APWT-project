"use client"

import { Advertisement } from "@/lib/types"
import Modal from "@/components/Modal"
import InfoGrid from "@/components/InfoGrid"
import ListState from "@/components/ListState"
import useFetch from "@/hooks/useFetch"
import { Revenue } from "./page"

type RevenueRecord = Omit<Revenue, "advertisement"> & { advertisement: Advertisement | null }

interface RevenueDetailsProps {
    id: number,
    onClose: () => void,
}


// One advertising revenue record, with the campaign that paid it
export default function RevenueDetails({ id, onClose }: RevenueDetailsProps) {

    const { data: record, loading, error, reload } = useFetch<RevenueRecord>("/advertising-revenue/" + id)
    const ad = record?.advertisement


    return (
        <Modal title={"Revenue record #" + id} subtitle={ad?.campaign_name} onClose={onClose}>
            <div className="mt-4">
                {
                    (record == undefined) ? (
                        <ListState loading={loading} error={error} count={0} emptyText="" onRetry={reload} />
                    ) : (
                        <InfoGrid items={[
                            { label: "Amount", value: "Tk " + record.amount },
                            { label: "Recorded", value: new Date(record.recorded_at).toLocaleString("en-GB") },
                            { label: "Period start", value: record.period_start },
                            { label: "Period end", value: record.period_end },
                            { label: "Campaign", value: (ad) ? "#" + ad.ad_id + " " + ad.campaign_name : "-" },
                            { label: "Campaign status now", value: ad?.ad_status.replaceAll("_", " ") },
                            { label: "Payment reference", value: record.payment_ref },
                        ]} />
                    )
                }
            </div>

            <div className="flex justify-end mt-6"><button className="btn btn-white" onClick={onClose}>Close</button></div>
        </Modal>
    )
}
