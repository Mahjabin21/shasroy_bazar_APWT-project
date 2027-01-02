"use client"
import axios from "axios"
import { useState } from "react"
import { authHeader, getErrorMessage } from "@/lib/api"

type Props = {
    value: string
    disabled: boolean
    busy: (active: boolean) => void
    onPhoto: (url: string) => void
}

export default function ExpiryPhoto({ value, disabled, busy, onPhoto }: Props) {
    const [error, setError] = useState("")
    const [sending, setSending] = useState(false)

    async function upload(file: File) {
        setError("")
        if (!["image/jpeg", "image/png"].includes(file.type) || file.size > 3145728 || !file.size) {
            setError("Choose a JPEG or PNG up to 3 MB.")
            return
        }
        busy(true)
        setSending(true)
        try {
            const result = await axios.post<{ url: string }>("/api/expiry-photo", file, {
                headers: { ...authHeader().headers, "Content-Type": file.type },
            })
            onPhoto(result.data.url)
        } catch (err) {
            setError(getErrorMessage(err))
        } finally {
            setSending(false)
            busy(false)
        }
    }

    return (
        <div className="min-w-0 mt-3">
            <label className="label" htmlFor="expiry-photo">Printed expiry date photo</label>
            <p className="text-sm text-muted">JPEG or PNG up to 3 MB. Upload only the product label.</p>
            <div className="my-3 flex flex-wrap items-center gap-3">
                <label className={disabled || sending ? "opacity-60" : "cursor-pointer"}>
                    <input id="expiry-photo" type="file" accept="image/jpeg,image/png"
                        aria-label={value ? "Replace expiry photo" : "Choose expiry photo"}
                        disabled={disabled || sending} className="peer sr-only"
                        onChange={e => {
                            const file = e.target.files?.[0]
                            // Allow the same file to be selected again after a failed upload.
                            e.target.value = ""
                            if (file) void upload(file)
                        }} />
                    <span className="btn btn-white peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2">
                        {value ? "Replace photo" : "Choose photo"}
                    </span>
                </label>
                <div role="status" className="flex flex-wrap items-center gap-2 text-sm">
                    {sending ? "Uploading photo..." : value && /^https?:\/\//i.test(value) && <>
                        <span>Photo attached</span>
                        <a href={value} className="link" target="_blank" rel="noopener noreferrer">View photo</a>
                    </>}
                </div>
            </div>
            {error && <p role="alert" className="error-text">{error} {value && "The previous photo is still selected."}</p>}
        </div>
    )
}
