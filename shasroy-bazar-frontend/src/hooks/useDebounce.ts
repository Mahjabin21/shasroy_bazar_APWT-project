"use client"

import { useEffect, useState } from "react"


// Gives the value back only after the person stops typing.
// Example: const word = useDebounce(search)
export default function useDebounce<T>(value: T, delay: number = 400): T {

    let [late, setLate] = useState<T>(value)

    useEffect(() => {
        const timer = setTimeout(() => setLate(value), delay)

        // another letter was typed: start the waiting time again
        return () => clearTimeout(timer)
    }, [value, delay])

    return late
}
