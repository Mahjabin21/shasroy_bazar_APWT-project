"use client"

import { useRef, useState } from "react"
import { getErrorMessage } from "@/lib/api"


// Sends a form or a button action once, even on a double-click.
// Example:
//   const { sending, error, send } = useSend()
//   const ok = await send(() => axios.post(API_URL + "/zones", body, authHeader()))
export default function useSend() {

    let [sending, setSending] = useState<boolean>(false)
    let [error, setError] = useState<string>("")

    // a ref changes at once, a state only after the next render.
    // so the second click of a double-click is already stopped here
    const busy = useRef<boolean>(false)

    async function send(action: () => Promise<unknown>): Promise<boolean> {

        if (busy.current) {
            return false
        }

        busy.current = true
        setSending(true)
        setError("")

        try {
            await action()
            return true
        }
        catch (err) {
            setError(getErrorMessage(err))
            return false
        }
        finally {
            busy.current = false
            setSending(false)
        }
    }

    return { sending, error, send, clearError: () => setError("") }
}
