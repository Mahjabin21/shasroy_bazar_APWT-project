"use client"

import { useState } from "react"
import Link from "next/link"
import { Product } from "@/lib/types"
import { addToCart } from "@/lib/cart"
import { percentOff } from "@/lib/prices"
import DaysLeft from "./DaysLeft"
import ProductImage from "./ProductImage"


interface ProductCardProps {
    product: Product,
    href: string,
}


export default function ProductCard({ product, href }: ProductCardProps) {

    let [added, setAdded] = useState<boolean>(false)

    const soldOut = Number(product.quantityAvailable) < 1

    return (
        <div className="bg-surface border border-line rounded-xl p-3.5 flex flex-col hover:border-primary hover:shadow-md transition-shadow">
            <Link href={href} className="flex flex-col">
                <span className="relative">
                    <ProductImage name={product.productName} category={product.category} url={product.productPhotoUrl} sizes="(min-width: 1280px) 20vw, (min-width: 640px) 33vw, 90vw" className="w-full h-36" />
                    <span className="absolute left-0 top-0 leading-none"><DaysLeft expiryDate={product.expiryDate} /></span>
                </span>
                <span className="text-base font-bold leading-snug mt-3">{product.productName}</span>
                <span className="text-sm text-muted">1 {product.unit}</span>
            </Link>

            <div className="flex flex-wrap items-end justify-between gap-2 mt-auto pt-2">
                <p className="leading-tight">
                    {(percentOff(product) > 0) ? (<span className="block text-xs text-muted line-through">৳{product.merchantOriginalPrice}</span>) : (<></>)}
                    <span className="block text-base font-bold">৳{product.systemPrice}</span>
                </p>

                <button className="btn btn-primary !min-h-9 !px-4" disabled={soldOut} aria-label={"Add to cart: " + product.productName} onClick={() => {
                    addToCart({ type: "listing", id: product.listingId, name: product.productName, price: Number(product.systemPrice), quantity: 1 })
                    setAdded(true)
                }}>
                    {(soldOut) ? "Sold out" : (added) ? "Added ✓" : "Add"}
                </button>
            </div>
        </div>
    )

}
