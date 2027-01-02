"use client"
import Pagination from "@/components/Pagination"
import ListState from "@/components/ListState"
import usePages from "@/hooks/usePages"
import useFetch from "@/hooks/useFetch"

import { Bundle } from "@/lib/types"
import AddToCart from "@/components/AddToCart"
import ProductImage from "@/components/ProductImage"


// how many of this bundle the store can sell with its stock now
function bundlesInStock(b: Bundle): number {
    return Math.min(...(b.items ?? []).map((item) => Math.floor(Number(item.product.quantityAvailable) / Number(item.quantity))))
}


export default function CustomerBundlesPage() {

    const {data, loading, error, reload} = useFetch<{ bundles: Bundle[] }>("/bundles/available")
    const bundles = data?.bundles ?? []
    const pager = usePages(bundles, 10)

    return (
        <div>
            <div className="overflow-x-auto mb-3"><Pagination page={pager.page} totalPages={pager.totalPages} onChange={pager.setPage} /></div>
            {error && <ListState error={error} loading={loading} count={0} emptyText="" onRetry={reload} />}

            {
                (loading) ? (<p>Loading bundles...</p>) : error ? null : (bundles.length == 0) ? (
                    <p className="text-muted">No bundles available in your zone right now.</p>
                ) : (<></>)
            }

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4 gap-5">
                {
                    pager.shown.map((b) => (
                        <div key={b.bundleId} className="card p-5 flex flex-col">
                            <div className="flex justify-center gap-2 bg-cream rounded-xl p-6 mb-4">
                                {
                                    (b.items ?? []).slice(0, 4).map((item) => (
                                        <ProductImage key={item.listingId} name={item.product.productName} category={item.product.category} url={item.product.productPhotoUrl} sizes="56px" className="size-14 bg-surface" />
                                    ))
                                }
                            </div>
                            <p className="card-title">{b.bundleName}</p>
                            <p className="text-2xl font-bold text-primary">৳{b.bundlePrice}</p>

                            <p className="text-sm font-semibold mt-3">Contains:</p>
                            <ul className="text-sm text-muted list-disc ml-5">
                                {
                                    (b.items ?? []).map((item) => (
                                        <li key={item.listingId}>{Number(item.quantity)} × {item.product.productName} ({item.product.unit})</li>
                                    ))
                                }
                            </ul>

                            <AddToCart type="bundle" id={b.bundleId} name={b.bundleName} price={Number(b.bundlePrice)} maxQuantity={bundlesInStock(b)} />
                        </div>
                    ))
                }
            </div>
        </div>
    )
}
