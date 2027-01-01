"use client"
import { useState } from "react"
import { MarketPrice, PickedProduct } from "@/lib/marketPrices"
import ListState from "@/components/ListState"
import Pagination from "@/components/Pagination"
import Tabs from "@/components/Tabs"
import usePages from "@/hooks/usePages"

interface PriceTableProps {
    prices: MarketPrice[],
    loading: boolean,
    error: string,
    onRetry: () => void,
    onPick: (product: PickedProduct) => void,
}


export default function PriceTable({ prices, loading, error, onRetry, onPick }: PriceTableProps) {

    let [tab, setTab] = useState<string>("All")
    let [search, setSearch] = useState<string>("")

    const word = search.trim().toLowerCase()
    const oldCount = prices.filter((p) => p.isOld).length

    const found = prices.filter((p) => (tab == "All" || p.isOld)
        && (p.category + " " + (p.productName ?? "") + " " + p.sourceName).toLowerCase().includes(word))
    const { shown, page, totalPages, setPage } = usePages(found, 10)


    return (
        <div className="table-box">
            <div className="flex flex-wrap items-center gap-3 px-6 py-4">
                <h2 className="text-xl font-bold mr-auto">Market prices ({prices.length})</h2>
                <Tabs options={["All", "Old prices"]} value={tab} onChange={setTab} />
                <input className="input w-full sm:w-56" type="text" aria-label="Search prices" placeholder="Search a product" value={search} onChange={(e) => setSearch(e.target.value)}></input>
            </div>

            {
                (oldCount > 0) ? (
                    <p role="status" className="bg-gold-tint text-gold-text font-medium px-6 py-3">
                        {oldCount} imported {(oldCount == 1) ? "price is" : "prices are"} older than 7 days. Import a new list, or press Update to check a price.
                    </p>
                ) : (<></>)
            }

            <table className="table">
                <thead>
                    <tr><th>Product</th><th>Category</th><th>Price</th><th>Source</th><th>Date</th><th>Approved by</th><th>Action</th></tr>
                </thead>
                <tbody>
                    {
                        shown.map((p) => (
                            <tr key={p.referenceId}>
                                <td className="font-semibold">{p.productName ?? "Any product"}<span className="block text-xs font-normal text-muted">per {p.unit}</span></td>
                                <td className="text-muted">{p.category}</td>
                                <td className="whitespace-nowrap">
                                    <span className="font-semibold">Tk {p.marketPrice}</span>
                                    {(p.lowestPrice) ? (<span className="block text-xs text-muted">{p.lowestPrice} to {p.highestPrice}</span>) : (<></>)}
                                </td>
                                <td className="text-muted">{p.sourceName}</td>
                                <td className="whitespace-nowrap">
                                    <span className="text-muted">{p.priceDate}</span>
                                    {(p.isOld) ? (<span className="ml-2 rounded-full bg-gold-tint text-gold-text text-xs font-semibold px-2.5 py-1">Old</span>) : (<></>)}
                                </td>
                                <td className="text-muted">{p.approvedBy ?? "Unknown"}</td>
                                <td><button className="btn btn-white" aria-label={"Update the price of " + (p.productName ?? p.category)} onClick={() => onPick({ category: p.category, productName: p.productName ?? "", unit: p.unit, marketPrice: p.marketPrice })}>Update</button></td>
                            </tr>
                        ))
                    }
                </tbody>
            </table>
            <ListState loading={loading} error={error} count={shown.length} emptyText={(prices.length == 0) ? "No market prices yet. Import a list or add one price." : "No price found."} onRetry={onRetry} />

            {(totalPages > 1) ? (<div className="px-6 py-4"><Pagination page={page} totalPages={totalPages} onChange={setPage} /></div>) : (<></>)}
        </div>
    )
}
