"use client"
import { useState } from "react"
import axios from "axios"
import { API_URL } from "@/lib/api"
import useSend from "@/hooks/useSend"
import useCountdown from "@/hooks/useCountdown"
import Message from "@/components/Message"
import SubmitButton from "@/components/SubmitButton"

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
    let [codeError, setCodeError] = useState<string>("")
    let [success, setSuccess] = useState<string>("")
    const { sending, error, send, clearError } = useSend()

    // the moment a new code can be asked for
    const wait = useCountdown(sent.resendInSeconds)

    const Validate = () => {
        setSuccess("")
        clearError()

        if (code.length != sent.codeLength || !/^\d+$/.test(code)) {
            setCodeError("Enter the " + sent.codeLength + "-digit code from the email")
            return false
        }

        setCodeError("")
        return true
    }

    const sendCode = async () => {
        const ok = await send(() => axios.post(API_URL + "/auth/register/verify", {
            registrationId: sent.registrationId,
            code: code,
        }))

        if (ok) {
            onVerified()
        }
    }

    const resendCode = async () => {
        setSuccess("")
        setCodeError("")

        await send(async () => {
            const res = await axios.post<CodeSentData>(API_URL + "/auth/register/resend", {
                registrationId: sent.registrationId,
            })

            setCode("")
            wait.start(res.data.resendInSeconds)
            setSuccess("We sent a new code. The old one no longer works.")
        })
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
                <span className="error-text" role="alert">{codeError}</span>

                <SubmitButton className="btn btn-primary mt-5 w-full" text="Verify and create account" sending={sending} sendingText="Please wait..." />
            </form>

            <Message success={success} error={error} />

            <div className="flex flex-wrap justify-between gap-3 mt-5">
                <button type="button" className="link" onClick={onBack}>Change my details</button>
                {
                    (wait.seconds > 0) ? (
                        <span className="text-muted">Send a new code in {wait.seconds} s</span>
                    ) : (
                        <button type="button" className="link" disabled={sending} onClick={resendCode}>Send a new code</button>
                    )
                }
            </div>
        </div>
    )
}
