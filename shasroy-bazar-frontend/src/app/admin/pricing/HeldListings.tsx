import { Product } from "@/lib/types"
import { PickedProduct } from "@/lib/marketPrices"

export type HeldListing = Product & {
    merchant: {
        businessName: string,
    },
}

interface HeldListingsProps {
    listings: HeldListing[],
    onPick: (product: PickedProduct) => void,
}


// Listings on hold, because no market price was found for them
export default function HeldListings({ listings, onPick }: HeldListingsProps) {

    if (listings.length == 0) {
        return <></>
    }

    return (
        <div className="card p-6 mb-6">
            <h2 className="text-xl font-bold mb-1">Waiting for a market price ({listings.length})</h2>
            <p className="text-[13px] text-muted mb-3">Customers cannot see these listings. Add a price, then approve the listing on the Products page.</p>

            <ul className="max-h-80 overflow-y-auto">
                {
                    listings.map((p) => (
                        <li key={p.listingId} className="flex flex-wrap items-center gap-x-6 gap-y-2 border-b border-line last:border-0 py-3">
                            <span className="flex-1 min-w-48 break-words">
                                <b>{p.productName}</b> <span className="text-muted">per {p.unit} · {p.category}</span>
                                <span className="block text-xs text-muted">{p.merchant.businessName}, their own price is Tk {p.merchantOriginalPrice}</span>
                            </span>
                            <button className="btn btn-gold" aria-label={"Add a price for " + p.productName} onClick={() => onPick({ category: p.category, productName: p.productName, unit: p.unit, marketPrice: "" })}>Add price</button>
                        </li>
                    ))
                }
            </ul>
        </div>
    )
}
