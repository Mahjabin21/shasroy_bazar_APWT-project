"use client"

import { useState } from "react"


// Splits a loaded list into pages. Use it with the Pagination component.
// Example: const { shown, page, totalPages, setPage } = usePages(users, 10)
export default function usePages<T>(items: T[], perPage: number = 10) {

    let [picked, setPage] = useState<number>(1)

    const totalPages = Math.max(1, Math.ceil(items.length / perPage))

    // a search can make the list shorter than the page that was open
    const page = Math.min(picked, totalPages)

    return { shown: items.slice((page - 1) * perPage, page * perPage), page, totalPages, setPage }
}
