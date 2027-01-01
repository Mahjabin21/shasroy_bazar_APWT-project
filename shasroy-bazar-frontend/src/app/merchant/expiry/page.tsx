"use client"

import { useEffect, useState } from "react"
import axios from "axios"
import Link from "next/link"
import { API_URL, authHeader, getErrorMessage } from "@/lib/api"
import { Product } from "@/lib/types"
import { salePrice } from "@/lib/prices"
import { daysLeft } from "@/lib/dates"
import DaysLeft from "@/components/DaysLeft"
import StatCard from "@/components/StatCard"
import Message from "@/components/Message"
import ProductImage from "@/components/ProductImage"


export default function MerchantExpiryPage() {

    let [products, setProducts] = useState<Product[]>([])
    let [range, setRange] = useState<number>(30)
    let [error, setError] = useState<string>("")

    useEffect(() => {
        async function loadData() {
            try {
                const res = await axios.get<Product[]>(API_URL + "/products/my", authHeader())
                // removed products are no longer for sale, so there is nothing left to do for them
                setProducts(res.data.filter((p) => p.listingStatus != "REMOVED"))
            }
            catch (err) {
                setError(getErrorMessage(err))
            }
        }

        loadData()
    }, [])

    const shown = products
        .filter((p) => daysLeft(p.expiryDate) <= range)
        .sort((a, b) => daysLeft(a.expiryDate) - daysLeft(b.expiryDate))


    return (
        <div>
            <Message error={error} />

            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-5 mb-6">
                <StatCard label="Within 7 days" value={products.filter((p) => daysLeft(p.expiryDate) <= 7).length} color="gold" />
                <StatCard label="Within 14 days" value={products.filter((p) => daysLeft(p.expiryDate) <= 14).length} />
                <StatCard label="Within 30 days" value={products.filter((p) => daysLeft(p.expiryDate) <= 30).length} />
                <StatCard label="Safe for 30 days or more" value={products.filter((p) => daysLeft(p.expiryDate) > 30).length} color="mint" />
            </div>

            <div className="grid grid-cols-1 xl:grid-cols-[1fr_380px] gap-6 items-start">
                <div className="table-box">
                    <div className="flex items-center justify-between px-6 py-4">
                        <h2 className="text-xl font-bold">Near-expiry items</h2>
                        <select className="input font-semibold" value={range} onChange={(e) => setRange(Number(e.target.value))}>
                            <option value={7}>Next 7 days</option>
                            <option value={14}>Next 14 days</option>
                            <option value={30}>Next 30 days</option>
                        </select>
                    </div>
                    <table className="table">
                        <thead>
                            <tr><th>Product</th><th>Quantity</th><th>Expiry date</th><th>Price</th><th>Time left</th><th>Action</th></tr>
                        </thead>
                        <tbody>
                            {
                                shown.map((p) => (
                                    <tr key={p.listingId}>
                                        <td><span className="flex items-center gap-2.5 font-semibold"><ProductImage name={p.productName} category={p.category} url={p.productPhotoUrl} />{p.productName}</span></td>
                                        <td>{Number(p.quantityAvailable)} {p.unit}</td>
                                        <td className="text-muted">{p.expiryDate}</td>
                                        <td className="font-semibold">{salePrice(p)}</td>
                                        <td><DaysLeft expiryDate={p.expiryDate} /></td>
                                        <td>
                                            {
                                                (p.listingStatus == "ACTIVE" && p.moderationStatus == "APPROVED" && Number(p.quantityAvailable) > 0) ? (
                                                    <Link href="/merchant/donations" className="btn btn-gold">Donate</Link>
                                                ) : (<></>)
                                            }
                                        </td>
                                    </tr>
                                ))
                            }
                        </tbody>
                    </table>
                    {(shown.length == 0) ? (<p className="text-muted p-6">Nothing expires in this period.</p>) : (<></>)}
                </div>

                <div className="rounded-2xl bg-gold-tint border border-gold-line p-6">
                    <h2 className="text-xl font-bold mb-2">Tip</h2>
                    <p className="text-muted mb-4">
                        The platform removes products automatically when they get too close to their expiry date.
                        Donate them before that, so the food is not wasted.
                    </p>
                    <Link href="/merchant/donations" className="font-semibold text-gold-text hover:underline">Donate items →</Link>
                </div>
            </div>
        </div>
    )
}
