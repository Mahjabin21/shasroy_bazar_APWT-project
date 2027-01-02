import axios from "axios"
import Link from "next/link"
import { cookies } from "next/headers"
import { API_URL, authHeader, getErrorMessage } from "@/lib/api"
import { Product } from "@/lib/types"
import { percentOff } from "@/lib/prices"
import AddToCart from "@/components/AddToCart"
import ProductImage from "@/components/ProductImage"
import DaysLeft from "@/components/DaysLeft"


// SSR: rendered on the server on every request, using the login cookie
export const instant = false

export default async function ProductDetailsPage({ params }: PageProps<"/customer/products/[id]">) {

    const { id } = await params
    const token = (await cookies()).get("token")?.value ?? ""

    let product: Product | null = null
    let error: string = ""

    try {
        const response = await axios.get<Product>(API_URL + "/products/" + id, authHeader(token))
        product = response.data
    }
    catch (err) {
        error = getErrorMessage(err)
    }

    const inStock = (product != null && Number(product.quantityAvailable) >= 1)

    return (
        <div>
            <Link href="/customer/products" className="link">← Back to products</Link>

            {
                (product == null) ? (
                    <p className="text-danger mt-4">{error}</p>
                ) : (
                    <>
                        <div className="grid grid-cols-1 lg:grid-cols-[45fr_55fr] gap-5 mt-4 items-start">
                            <div className="card p-5">
                                <ProductImage name={product.productName} category={product.category} url={product.productPhotoUrl} sizes="(min-width: 1024px) 40vw, 90vw" className="w-full aspect-4/3 bg-cream" />
                                <p className="font-semibold mt-3">{product.productName}</p>
                                <div className="flex flex-wrap gap-4 mt-1">
                                    {(product.productPhotoUrl) ? (<a href={product.productPhotoUrl} target="_blank" className="link text-sm">Product photo</a>) : (<></>)}
                                    <a href={product.expiryPhotoUrl} target="_blank" className="link text-sm">Expiry date photo</a>
                                </div>
                            </div>

                            <div className="card p-6">
                                <div className="flex items-center gap-3">
                                    <span className={(inStock) ? "rounded-full bg-mint text-primary text-xs font-semibold px-2.5 py-1" : "rounded-full bg-red-100 text-red-800 text-xs font-semibold px-2.5 py-1"}>{(inStock) ? "IN STOCK" : "OUT OF STOCK"}</span>
                                    <span className="text-sm text-muted">{product.category}</span>
                                </div>
                                <h1 className="text-4xl font-bold mt-2">{product.productName}</h1>
                                <p className="text-[40px] font-bold text-primary leading-tight mt-3">৳{product.systemPrice} <span className="text-lg font-normal text-muted">/ {product.unit}</span></p>
                                {
                                    (percentOff(product) > 0) ? (
                                        <p className="text-sm text-muted">
                                            Regular price <s>৳{product.merchantOriginalPrice}</s> · <b className="text-gold-text">You save {percentOff(product)}%</b>
                                        </p>
                                    ) : (<></>)
                                }

                                <div className="flex items-center justify-between gap-3 border-t border-line mt-4 pt-4">
                                    <div>
                                        <p className="text-sm text-muted">Sold by</p>
                                        <p className="font-semibold">A verified merchant in your zone</p>
                                    </div>
                                    <span className="rounded-[10px] bg-mint text-primary text-xs px-2.5 py-1">✓ Verified merchant</span>
                                </div>

                                <p className="text-sm font-semibold text-primary mt-3">Availability: {Number(product.quantityAvailable)} {product.unit} in stock</p>
                                <div className="flex items-center gap-2 text-sm text-muted mt-1">Best before {product.expiryDate} <DaysLeft expiryDate={product.expiryDate} /></div>

                                <AddToCart type="listing" id={product.listingId} name={product.productName} price={Number(product.systemPrice)} maxQuantity={Number(product.quantityAvailable)} />
                            </div>
                        </div>

                        <div className="card p-5 mt-5">
                            <h2 className="text-lg font-bold mb-2">Product description</h2>
                            <p className="text-muted">{product.description ?? "No description provided."}</p>
                            <div className="grid grid-cols-2 lg:grid-cols-5 gap-4 border-t border-line mt-4 pt-4">
                                <div><p className="text-xs text-muted">Category</p><p className="font-semibold mt-1">{product.category}</p></div>
                                <div><p className="text-xs text-muted">Unit</p><p className="font-semibold mt-1">{product.unit}</p></div>
                                <div><p className="text-xs text-muted">Fulfilment</p><p className="font-semibold mt-1">Pickup</p></div>
                                <div><p className="text-xs text-muted">Availability</p><p className="font-semibold text-primary mt-1">{(inStock) ? "In stock" : "Out of stock"}</p></div>
                                <div><p className="text-xs text-muted">Expiry date</p><p className="font-semibold mt-1">{product.expiryDate}</p></div>
                            </div>
                        </div>
                    </>
                )
            }
        </div>
    )
}
