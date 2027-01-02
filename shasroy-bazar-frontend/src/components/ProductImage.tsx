"use client"

import { useState } from "react"
import Image from "next/image"
import { productArt } from "@/lib/foodArt"


interface ProductImageProps {
    name: string,
    category?: string,
    url?: string | null,
    className?: string,
    sizes?: string,         // how wide the photo is on the page, so a small copy is sent for a small place
}


// The merchant's photo, or one of our photos when there is no photo or the link is broken
export default function ProductImage({ name, category, url, className, sizes }: ProductImageProps) {

    let [broken, setBroken] = useState<boolean>(false)

    const hasPhoto = (url != null && url != "" && broken == false)

    return (
        <span className={"relative inline-flex shrink-0 items-center justify-center overflow-hidden rounded-[10px] " + (className ?? "size-11 bg-cream")}>
            {
                (hasPhoto) ? (
                    // a plain img, because merchants can link photos from any website
                    // ref: on a page made by the server, the photo can fail before onError is connected
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={url} alt="" loading="lazy" onError={() => setBroken(true)} className="photo size-full object-cover"
                        ref={(img) => { if (img?.complete && img.naturalWidth == 0) { setBroken(true) } }}></img>
                ) : (
                    <Image src={productArt(name, category)} alt="" fill sizes={sizes ?? "44px"} className="photo object-cover" />
                )
            }
        </span>
    )

}
