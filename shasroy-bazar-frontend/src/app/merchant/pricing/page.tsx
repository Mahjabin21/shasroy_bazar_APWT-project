"use client"

import { useEffect, useState } from "react"
import axios from "axios"
import { API_URL, authHeader, getErrorMessage } from "@/lib/api"
import { Product } from "@/lib/types"
import { percentOff, salePrice } from "@/lib/prices"
import StatCard from "@/components/StatCard"
import Message from "@/components/Message"
import ProductImage from "@/components/ProductImage"


export default function MerchantPricingPage() {

    let [products, setProducts] = useState<Product[]>([])
    let [error, setError] = useState<string>("")

    useEffect(() => {
        async function loadData() {
            try {
                const res = await axios.get<Product[]>(API_URL + "/products/my", authHeader())
                setProducts(res.data.filter((p) => p.listingStatus != "REMOVED"))
            }
            catch (err) {
                setError(getErrorMessage(err))
            }
        }

        loadData()
    }, [])

    const discounted = products.filter((p) => percentOff(p) > 0)
    const average = (discounted.length > 0) ? Math.round(discounted.reduce((sum, p) => sum + percentOff(p), 0) / discounted.length) : 0


    return (
        <div>
            <Message error={error} />

            <div className="grid grid-cols-1 xl:grid-cols-[1fr_380px] gap-6 items-start">
                <div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-5 mb-6">
                        <StatCard label="Priced products" value={products.length} />
                        <StatCard label="Discounted" value={discounted.length} />
                        <StatCard label="Average discount" value={average + "%"} color="gold" />
                    </div>

                    <div className="table-box">
                        <h2 className="text-xl font-bold px-6 py-5">Prices & discounts</h2>
                        <table className="table">
                            <thead>
                                <tr><th>Product</th><th>Your price</th><th>Discount</th><th>Sale price</th><th>Unit</th></tr>
                            </thead>
                            <tbody>
                                {
                                    products.map((p) => (
                                        <tr key={p.listingId}>
                                            <td><span className="flex items-center gap-2.5 font-semibold"><ProductImage name={p.productName} category={p.category} url={p.productPhotoUrl} />{p.productName}</span></td>
                                            <td className={(percentOff(p) > 0) ? "text-muted line-through" : "text-muted"}>Tk {p.merchantOriginalPrice}</td>
                                            <td>{(percentOff(p) > 0) ? (<span className="rounded-full bg-gold-tint text-gold-text text-xs font-semibold px-2.5 py-1">{percentOff(p)}% OFF</span>) : (<span className="text-muted">No discount</span>)}</td>
                                            <td className="font-semibold text-primary">{salePrice(p)}</td>
                                            <td className="text-muted">{p.unit}</td>
                                        </tr>
                                    ))
                                }
                            </tbody>
                        </table>
                        {(products.length == 0) ? (<p className="text-muted p-6">No products yet.</p>) : (<></>)}
                    </div>
                </div>

                <div className="card p-6">
                    <h2 className="text-xl font-bold mb-2">How prices are set</h2>
                    <p className="text-muted mb-3">The platform sets every selling price, so customers always pay a fair amount.</p>
                    <div className="rounded-xl bg-mint-soft border border-mint-line p-4">
                        <p className="text-xs font-semibold uppercase tracking-wide text-primary mb-1">Sale price</p>
                        <p className="font-semibold">Market reference price − platform discount</p>
                    </div>
                    <p className="text-muted mt-3">The reference price is the price printed on the pack (MRP) when you sent it, or else a market price from the administrator. &quot;On hold&quot; means that no price was found yet. You get a notification when it has one.</p>
                    <p className="text-muted mt-3">Bundle prices are added up from the sale prices of their products.</p>
                </div>
            </div>
        </div>
    )
}
