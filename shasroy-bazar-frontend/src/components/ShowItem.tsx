"use client"

import { useEffect } from "react"
import { usePathname, useSearchParams } from "next/navigation"


// A notification opens a page with ?item=12. This finds number 12 on that page,
// opens it, scrolls to it and marks it with a frame for a moment.
//
// A page joins in with one of these attributes:
//   data-item={r.refund_id}        this row or card is number 12
//   data-item-open={c.complaintId} number 12 opens with a click on this
export default function ShowItem() {

    const pathname = usePathname()
    const item = useSearchParams().get("item") ?? ""

    useEffect(() => {
        // only a number, because it becomes part of a selector
        if (!/^\d+$/.test(item)) {
            return
        }

        let opened = false

        // true when the item was found and shown
        function show(): boolean {
            const main = document.querySelector("main")
            const opener = main?.querySelector<HTMLElement>('[data-item-open="' + item + '"]')

            if (opener && opened == false) {
                opened = true
                opener.click()
            }

            const row = main?.querySelector<HTMLElement>('[data-item="' + item + '"]')

            if (!row) {
                return false
            }

            row.scrollIntoView({ block: "center" })
            row.animate(
                [{ outline: "3px solid var(--color-gold)", outlineOffset: "-3px" }, { outline: "3px solid transparent", outlineOffset: "-3px" }],
                { duration: 3000, easing: "ease-in" }
            )
            return true
        }

        if (show()) {
            return
        }

        // the list is still loading: look again after every change of the page
        const observer = new MutationObserver(() => {
            if (show()) {
                observer.disconnect()
            }
        })
        observer.observe(document.body, { childList: true, subtree: true })

        // a free server can need a minute to wake up
        const timer = setTimeout(() => observer.disconnect(), 90000)

        return () => {
            observer.disconnect()
            clearTimeout(timer)
        }
    }, [pathname, item])

    return (<></>)
}
