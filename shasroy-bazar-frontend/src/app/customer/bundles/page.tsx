"use client"

import { useEffect, useState } from "react"
import axios from "axios"
import { API_URL, authHeader, getErrorMessage } from "@/lib/api"
import { Bundle } from "@/lib/types"
import AddToCart from "@/components/AddToCart"
import Message from "@/components/Message"
import ProductImage from "@/components/ProductImage"


// how many of this bundle the store can sell with its stock now
function bundlesInStock(b: Bundle): number {
    return Math.min(...(b.items ?? []).map((item) => Math.floor(Number(item.product.quantityAvailable) / Number(item.quantity))))
}


export default function CustomerBundlesPage() {

    let [bundles, setBundles] = useState<Bundle[]>([])
    let [loading, setLoading] = useState<boolean>(true)
    let [error, setError] = useState<string>("")

    useEffect(() => {
        async function loadData() {
            try {
                const res = await axios.get<{ bundles: Bundle[] }>(API_URL + "/bundles/available", authHeader())
                setBundles(res.data.bundles)
            }
            catch (err) {
                setError(getErrorMessage(err))
            }
            finally {
                setLoading(false)
            }
        }

        loadData()
    }, [])


    return (
        <div>
            <Message error={error} />

            {
                (loading) ? (<p>Loading bundles...</p>) : (bundles.length == 0 && error == "") ? (
                    <p className="text-muted">No bundles available in your zone right now.</p>
                ) : (<></>)
            }

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4 gap-5">
                {
                    bundles.map((b) => (
                        <div key={b.bundleId} className="card p-5 flex flex-col">
                            <div className="flex justify-center gap-2 bg-cream rounded-xl p-6 mb-4">
                                {
                                    (b.items ?? []).slice(0, 4).map((item) => (
                                        <ProductImage key={item.listingId} name={item.product.productName} category={item.product.category} url={item.product.productPhotoUrl} className="size-14 bg-surface" />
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
