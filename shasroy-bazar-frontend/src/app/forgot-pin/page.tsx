"use client"
import { Suspense, useEffect, useState } from "react"
import axios from "axios"
import Link from "next/link"
import { useSearchParams } from "next/navigation"
import { API_URL, getErrorMessage } from "@/lib/api"
import Message from "@/components/Message"
import LogoHeader from "@/components/LogoHeader"

export type FormData = {
    mobileNumber: string,
    code: string,
    pin: string,
    confirmPin: string,
}

export type ErrorData =
    {
        mobileNumber?: string,
        code?: string,
        pin?: string,
        confirmPin?: string,
    }

// What the backend answers, the same for every number
type CodeSentData = {
    message: string,
    resetId: string,
    codeLength: number,
    expiresInSeconds: number,
    resendInSeconds: number,
}


// The login page opens this page with ?as=merchant for the merchant PIN
export default function ForgotPinPage() {
    return (
        <Suspense>
            <ForgotPinStart />
        </Suspense>
    )
}


function ForgotPinStart() {

    const loginType = (useSearchParams().get("as") == "merchant") ? "merchant" : "user"

    // a new key starts the form again when the address changes
    return (<ForgotPinForm key={loginType} loginType={loginType} />)
}


function ForgotPinForm({ loginType }: { loginType: "user" | "merchant" }) {

    const isMerchant = (loginType == "merchant")
    const pinName = (isMerchant) ? "merchant PIN" : "PIN"
    const loginLink = "/login?as=" + loginType

    let [formData, setFormData] = useState<FormData>({ mobileNumber: "", code: "", pin: "", confirmPin: "" })
    let [errorData, setErrorData] = useState<ErrorData>({})
    // filled after the first step: the page then asks for the code
    let [sent, setSent] = useState<CodeSentData>()
    let [waitSeconds, setWaitSeconds] = useState<number>(0)
    let [busy, setBusy] = useState<boolean>(false)
    let [done, setDone] = useState<boolean>(false)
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

    const askForCode = async () => {
        setSuccess("")
        setError("")

        if (!/^01\d{9}$/.test(formData.mobileNumber)) {
            setErrorData({ mobileNumber: "Enter an 11-digit Bangladeshi number starting with 01" })
            return
        }
        setErrorData({})
        setBusy(true)

        try {
            const res = await axios.post<CodeSentData>(API_URL + "/auth/forgot-pin", {
                loginType: loginType,
                mobileNumber: formData.mobileNumber,
            })

            if (sent) {
                setSuccess("If the number is right, a new code is on its way. The old one no longer works.")
            }
            setSent(res.data)
            setWaitSeconds(res.data.resendInSeconds)
            setFormData({ ...formData, code: "" })
        }
        catch (err) {
            setError(getErrorMessage(err))
        }

        setBusy(false)
    }

    const Validate = () => {

        const errorObj: ErrorData = {}

        if (formData.code.length != sent?.codeLength) {
            errorObj.code = "Enter the " + sent?.codeLength + "-digit code from the email"
        }

        if (isMerchant) {
            if (!/^\d{6}$/.test(formData.pin)) {
                errorObj.pin = "Merchant PIN must be 6 digits"
            }
        }
        else if (!/^\d{4,6}$/.test(formData.pin)) {
            errorObj.pin = "PIN must be 4 to 6 digits"
        }

        if (formData.confirmPin != formData.pin) {
            errorObj.confirmPin = "The two PINs are not the same"
        }

        setErrorData(errorObj)

        return Object.keys(errorObj).length === 0;
    }

    const savePin = async () => {
        setSuccess("")
        setError("")
        setBusy(true)

        try {
            const res = await axios.post<{ message: string }>(API_URL + "/auth/reset-pin", {
                resetId: sent?.resetId,
                code: formData.code,
                pin: formData.pin,
            })

            setDone(true)
            setSent(undefined)
            // Next.js keeps a visited page in memory, so the PIN and code are cleared
            setFormData({ mobileNumber: "", code: "", pin: "", confirmPin: "" })
            setSuccess(res.data.message)
        }
        catch (err) {
            setError(getErrorMessage(err))
        }

        setBusy(false)
    }


    return (
        <div className="min-h-[calc(100vh/var(--zoom,1))] flex flex-col">
            <LogoHeader />

            <main className="flex-1 flex items-center justify-center px-4 py-10">
                <div className="card w-full max-w-[560px] p-6 sm:p-12">
                    <span className="inline-block rounded-full bg-gold-tint text-gold-text text-xs font-semibold px-3.5 py-1.5 mb-5">{(isMerchant) ? "MERCHANT" : "CUSTOMER"}</span>
                    <h1 className="text-[28px] font-bold leading-tight">Forgot your {pinName}?</h1>

                    {
                        (done) ? (
                            <>
                                <Message success={success} />
                                <Link href={loginLink} className="btn btn-primary w-full" onClick={() => setDone(false)}>Log in</Link>
                            </>
                        ) : (!sent) ? (
                            <>
                                <p className="text-[15px] text-muted mb-6">Enter your {(isMerchant) ? "store" : "mobile"} number. We send a code to the email {(isMerchant) ? "of the store owner" : "of your account"}.</p>

                                <form onSubmit={(e) => {
                                    e.preventDefault()

                                    if (!busy) {
                                        askForCode()
                                    }

                                }}>
                                    <label className="label" htmlFor="mobileNumber">{(isMerchant) ? "Store mobile number" : "Mobile number"}</label>
                                    <input className="input w-full" type="text" id="mobileNumber" inputMode="numeric" placeholder="01XXXXXXXXX" value={formData.mobileNumber} onChange={(e) => {
                                        setFormData({ ...formData, mobileNumber: e.target.value })
                                    }}></input>
                                    <span className="error-text">{errorData.mobileNumber}</span>

                                    <input className="btn btn-primary mt-6 w-full" type="submit" disabled={busy} value={(busy) ? "Sending..." : "Send code"}></input>
                                </form>

                                <Message error={error} />
                            </>
                        ) : (
                            <>
                                <p className="text-[15px] text-muted mb-6">
                                    If <strong className="text-ink">{formData.mobileNumber}</strong> has an account with an email, we sent a {sent.codeLength}-digit code to that email. It works for {Math.round(sent.expiresInSeconds / 60)} minutes. If you cannot find it, look in your spam folder.
                                </p>

                                <form onSubmit={(e) => {
                                    e.preventDefault()

                                    if (!busy && Validate()) {
                                        savePin()
                                    }

                                }}>
                                    <label className="label" htmlFor="code">Code</label>
                                    <input className="input w-full text-center text-2xl font-bold tracking-[0.4em]" type="text" id="code" inputMode="numeric" autoComplete="one-time-code" maxLength={sent.codeLength} autoFocus value={formData.code} onChange={(e) => {
                                        setFormData({ ...formData, code: e.target.value.replace(/\D/g, "") })
                                    }}></input>
                                    <span className="error-text">{errorData.code}</span>

                                    <label className="label mt-5" htmlFor="pin">New {pinName}</label>
                                    <input className="input w-full" type="password" id="pin" inputMode="numeric" autoComplete="new-password" maxLength={6} placeholder={(isMerchant) ? "6 digits" : "4 to 6 digits"} value={formData.pin} onChange={(e) => {
                                        setFormData({ ...formData, pin: e.target.value })
                                    }}></input>
                                    <span className="error-text">{errorData.pin}</span>

                                    <label className="label mt-5" htmlFor="confirmPin">New {pinName} again</label>
                                    <input className="input w-full" type="password" id="confirmPin" inputMode="numeric" autoComplete="new-password" maxLength={6} placeholder="Re-enter PIN" value={formData.confirmPin} onChange={(e) => {
                                        setFormData({ ...formData, confirmPin: e.target.value })
                                    }}></input>
                                    <span className="error-text">{errorData.confirmPin}</span>

                                    <input className="btn btn-primary mt-6 w-full" type="submit" disabled={busy} value={(busy) ? "Saving..." : "Save new PIN"}></input>
                                </form>

                                <Message success={success} error={error} />

                                <div className="flex flex-wrap justify-between gap-3 mt-5">
                                    <button type="button" className="link" onClick={() => {
                                        setSent(undefined)
                                        setSuccess("")
                                        setError("")
                                        setErrorData({})
                                    }}>Change the number</button>
                                    {
                                        (waitSeconds > 0) ? (
                                            <span className="text-muted">Send a new code in {waitSeconds} s</span>
                                        ) : (
                                            <button type="button" className="link" disabled={busy} onClick={askForCode}>Send a new code</button>
                                        )
                                    }
                                </div>
                                <p className="text-[13px] text-muted mt-5">No email in your account? Then no code can be sent. Please contact support.</p>
                            </>
                        )
                    }

                    {
                        (done) ? (<></>) : (<p className="text-center mt-6"><Link href={loginLink} className="link">Back to login</Link></p>)
                    }
                </div>
            </main>
        </div>
    )
}
