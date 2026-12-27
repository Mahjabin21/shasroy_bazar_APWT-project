"use client"
import { useEffect, useState } from "react"
import axios from "axios"
import { API_URL, getErrorMessage } from "@/lib/api"
import Message from "@/components/Message"

// What the backend answers after it emails a code
export type CodeSentData = {
    registrationId: string,
    email: string,
    codeLength: number,
    expiresInSeconds: number,
    resendInSeconds: number,
}

type VerifyEmailProps = {
    sent: CodeSentData,
    onVerified: () => void,
    onBack: () => void,
}


// Step 2 of registration (FR-01.1): the account is created only after the right code
export default function VerifyEmail({ sent, onVerified, onBack }: VerifyEmailProps) {

    let [code, setCode] = useState<string>("")
    let [waitSeconds, setWaitSeconds] = useState<number>(sent.resendInSeconds)
    let [busy, setBusy] = useState<boolean>(false)
    let [success, setSuccess] = useState<string>("")
    let [error, setError] = useState<string>("")

    // counts down to the moment a new code can be asked for
    useEffect(() => {
        if (waitSeconds <= 0) {
            return
        }

        const timer = setTimeout(() => setWaitSeconds(waitSeconds - 1), 1000)
        return () => clearTimeout(timer)
    }, [waitSeconds])

    const Validate = () => {
        if (code.length != sent.codeLength || !/^\d+$/.test(code)) {
            setSuccess("")
            setError("Enter the " + sent.codeLength + "-digit code from the email")
            return false
        }

        return true
    }

    const sendCode = async () => {
        setSuccess("")
        setError("")
        setBusy(true)

        try {
            await axios.post(API_URL + "/auth/register/verify", {
                registrationId: sent.registrationId,
                code: code,
            })

            onVerified()
        }
        catch (err) {
            setError(getErrorMessage(err))
            setBusy(false)
        }
    }

    const resendCode = async () => {
        setSuccess("")
        setError("")
        setBusy(true)

        try {
            const res = await axios.post<CodeSentData>(API_URL + "/auth/register/resend", {
                registrationId: sent.registrationId,
            })

            setCode("")
            setWaitSeconds(res.data.resendInSeconds)
            setSuccess("We sent a new code. The old one no longer works.")
        }
        catch (err) {
            setError(getErrorMessage(err))
        }

        setBusy(false)
    }


    return (
        <div>
            <h1 className="text-[32px] font-bold leading-tight">Check your email</h1>
            <p className="text-base text-muted mt-1.5 mb-6">
                We sent a {sent.codeLength}-digit code to <strong className="text-ink">{sent.email}</strong>. It works for {Math.round(sent.expiresInSeconds / 60)} minutes. If you cannot find it, look in your spam folder.
            </p>

            <form onSubmit={(e) => {
                e.preventDefault()

                if (Validate()) {
                    sendCode()
                }

            }}>
                <label className="label" htmlFor="code">Code</label>
                <input className="input w-full text-center text-2xl font-bold tracking-[0.4em]" type="text" id="code" inputMode="numeric" autoComplete="one-time-code" maxLength={sent.codeLength} autoFocus value={code} onChange={(e) => {
                    setCode(e.target.value.replace(/\D/g, ""))
                }}></input>

                <input className="btn btn-primary mt-5 w-full" type="submit" disabled={busy} value="Verify and create account"></input>
            </form>

            <Message success={success} error={error} />

            <div className="flex flex-wrap justify-between gap-3 mt-5">
                <button type="button" className="link" onClick={onBack}>Change my details</button>
                {
                    (waitSeconds > 0) ? (
                        <span className="text-muted">Send a new code in {waitSeconds} s</span>
                    ) : (
                        <button type="button" className="link" disabled={busy} onClick={resendCode}>Send a new code</button>
                    )
                }
            </div>
        </div>
    )
}
