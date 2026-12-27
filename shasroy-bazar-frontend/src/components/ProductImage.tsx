"use client"

import { useState } from "react"
import { productArt } from "@/lib/foodArt"


interface ProductImageProps {
    name: string,
    category?: string,
    url?: string | null,
    className?: string,
}


// The merchant's photo, or one of our photos when there is no photo or the link is broken
export default function ProductImage({ name, category, url, className }: ProductImageProps) {

    let [broken, setBroken] = useState<boolean>(false)

    const hasPhoto = (url != null && url != "" && broken == false)

    return (
        <span className={"inline-flex shrink-0 items-center justify-center overflow-hidden rounded-[10px] " + (className ?? "size-11 bg-cream")}>
            {/* a plain img, because merchants can link photos from any website */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={(hasPhoto) ? url : productArt(name, category)} alt="" loading="lazy" onError={() => setBroken(true)}
                className="photo size-full object-cover"></img>
        </span>
    )

}
