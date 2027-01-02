"use client"
import { stockPath, removalPath } from "@/lib/productActions"
import useFetch from "@/hooks/useFetch"
import Modal from "./Modal"
import ListState from "./ListState"

type Stock = { productName: string, listingStatus: string, quantityAvailable: number, unit: string }
type Removal = { product: { productName: string }, recordedExpiryDate: string, thresholdDays: number, removalTimestamp: string }

export default function ListingDetail({ id, removal = false, close }: {
    id: number, removal?: boolean, close: () => void
}) {
    const { data, loading, error, reload } = useFetch<Stock | Removal>(
        removal ? removalPath(id) : stockPath(id)
    )
    return (
        <Modal title={(removal ? "Expiry removal" : "Stock") + " · Listing #" + id} onClose={close}>
            {loading && <p role="status">Loading details...</p>}
            <ListState loading={loading} error={error} count={data ? 1 : 0} emptyText="No details available." onRetry={reload} />
            {data && !error && <div className="space-y-2 break-words">
                {"product" in data ? <>
                    <h3 className="card-title">{data.product.productName}</h3>
                    <p>Expiry date: {data.recordedExpiryDate}</p>
                    <p>Removal threshold: {data.thresholdDays} days</p>
                    <p>Removed: {new Date(data.removalTimestamp).toLocaleString()}</p>
                </> : <>
                    <h3 className="card-title">{data.productName}</h3>
                    <p>Available: {Number(data.quantityAvailable)} {data.unit}</p>
                    <p>Status: {data.listingStatus}</p>
                </>}
            </div>}
        </Modal>
    )
}
