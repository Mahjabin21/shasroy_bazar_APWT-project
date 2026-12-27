"use client"
import { useEffect, useState } from "react"
import Message from "@/components/Message"

interface EmailCodeProps {
    email: string,
    waitSeconds: number,
    validMinutes: number,
    busy: boolean,
    error: string,
    onSubmit: (code: string) => void,
    onResend: () => void,
    onBack: () => void,
}


// Step 2 of registration: type the 6-digit code from the email
export default function EmailCode({ email, waitSeconds, validMinutes, busy, error, onSubmit, onResend, onBack }: EmailCodeProps) {

    let [code, setCode] = useState<string>("")
    let [codeError, setCodeError] = useState<string>("")
    let [seconds, setSeconds] = useState<number>(waitSeconds)

    // count down until another code can be sent
    useEffect(() => {
        if (seconds <= 0) {
            return
        }

        const timer = setTimeout(() => setSeconds(seconds - 1), 1000)
        return () => clearTimeout(timer)
    }, [seconds])

    const Validate = () => {
        if (!/^\d{6}$/.test(code)) {
            setCodeError("Enter the 6-digit code")
            return false
        }

        setCodeError("")
        return true
    }


    return (
        <div>
            <h1 className="text-[32px] font-bold leading-tight">Check your email</h1>
            <p className="text-base text-muted mt-1.5 mb-6">We sent a 6-digit code to <span className="font-semibold text-ink break-all">{email}</span>. It works for {validMinutes} minutes.</p>

            <form onSubmit={(e) => {
                e.preventDefault()

                if (Validate()) {
                    onSubmit(code)
                }

            }}>
                <label className="label" htmlFor="emailOtp">Verification code</label>
                <input className="input w-full text-center text-2xl font-bold tracking-[0.4em]" type="text" id="emailOtp" inputMode="numeric" autoComplete="one-time-code" maxLength={6} placeholder="000000" autoFocus value={code} onChange={(e) => {
                    setCode(e.target.value.replace(/\D/g, ""))
                }}></input>
                <span className="error-text">{codeError}</span>

                <input className="btn btn-primary mt-5 w-full" type="submit" disabled={busy} value={(busy) ? "Please wait..." : "Verify and create account"}></input>
            </form>

            <Message error={error} />

            <div className="flex flex-wrap justify-between gap-3 mt-5">
                <button type="button" className="link cursor-pointer" disabled={busy} onClick={onBack}>Change my details</button>
                {
                    (seconds > 0) ? (
                        <span className="text-muted">Send again in {seconds}s</span>
                    ) : (
                        <button type="button" className="link cursor-pointer" disabled={busy} onClick={onResend}>Send a new code</button>
                    )
                }
            </div>
            <p className="text-[13px] text-muted mt-4">No email? Check your spam folder first.</p>
        </div>
    )
}
