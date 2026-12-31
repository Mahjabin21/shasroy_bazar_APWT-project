"use client"

import { useEffect, useState } from "react"


// Counts down one number every second and stops at 0.
// Example: const { seconds, start } = useCountdown(60)
export default function useCountdown(from: number = 0) {

    let [seconds, setSeconds] = useState<number>(from)

    useEffect(() => {
        if (seconds <= 0) {
            return
        }

        const timer = setTimeout(() => setSeconds(seconds - 1), 1000)
        return () => clearTimeout(timer)
    }, [seconds])

    return { seconds, start: setSeconds }
}
