"use client"
import { useState } from "react"
import axios from "axios"
import Link from "next/link"
import Logo from "@/components/Logo"
import { API_URL, getErrorMessage } from "@/lib/api"
import Message from "@/components/Message"
import BrandPanel from "@/components/BrandPanel"
import EmailCode from "./EmailCode"

export type FormData = {
    fullName: string,
    mobileNumber: string,
    email: string,
    dateOfBirth: string,
    pin: string,
    confirmPin: string,
    termsConsent: boolean,
}

export type ErrorData =
    {
        fullName?: string,
        mobileNumber?: string,
        email?: string,
        dateOfBirth?: string,
        pin?: string,
        confirmPin?: string,
        termsConsent?: string,
    }

// answer of POST /auth/register/send-code, with a number that changes for every new code
interface SentCode {
    count: number,
    email: string,
    mobileNumber: string,
    validMinutes: number,
    resendAfterSeconds: number,
}


export default function RegisterPage() {

    let [formData, setFormData] = useState<FormData>({
        fullName: "",
        mobileNumber: "",
        email: "",
        dateOfBirth: "",
        pin: "",
        confirmPin: "",
        termsConsent: false,
    })

    let [errorData, setErrorData] = useState<ErrorData>({})
    let [success, setSuccess] = useState<string>("")
    let [error, setError] = useState<string>("")

    // the code we sent, empty until step 2
    let [sent, setSent] = useState<SentCode>()
    let [showCode, setShowCode] = useState<boolean>(false)
    let [busy, setBusy] = useState<boolean>(false)

    const Validate = () => {

        const errorObj: ErrorData = {}

        if (formData.fullName.trim().length == 0) {
            errorObj.fullName = "Full name is required"
        }
        else if (formData.fullName.trim().length < 3) {
            errorObj.fullName = "Full name must be at least 3 characters"
        }

        if (formData.mobileNumber.trim().length == 0) {
            errorObj.mobileNumber = "Mobile number is required"
        }
        else if (!/^01\d{9}$/.test(formData.mobileNumber)) {
            errorObj.mobileNumber = "Enter an 11-digit Bangladeshi number starting with 01"
        }

        if (formData.email.trim().length == 0) {
            errorObj.email = "Email is required"
        }
        else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(formData.email.trim())) {
            errorObj.email = "Enter a valid email address"
        }

        if (formData.dateOfBirth.length == 0) {
            errorObj.dateOfBirth = "Date of birth is required"
        }
        else {
            let minBirth = new Date()
            minBirth.setFullYear(minBirth.getFullYear() - 18)

            if (new Date(formData.dateOfBirth) > minBirth) {
                errorObj.dateOfBirth = "You must be at least 18 years old"
            }
        }

        if (!/^\d{4,6}$/.test(formData.pin)) {
            errorObj.pin = "PIN must be 4 to 6 digits"
        }

        if (formData.confirmPin != formData.pin) {
            errorObj.confirmPin = "PINs do not match"
        }

        if (formData.termsConsent == false) {
            errorObj.termsConsent = "You must accept the terms and conditions"
        }

        setErrorData(errorObj)

        return Object.keys(errorObj).length === 0;
    }

    // Step 1: check the details and email the code
    const sendCode = async () => {
        setSuccess("")
        setError("")
        setBusy(true)

        try {
            const res = await axios.post(API_URL + "/auth/register/send-code", {
                email: formData.email.trim(),
                mobileNumber: formData.mobileNumber,
            })

            setSent({ count: (sent?.count ?? 0) + 1, email: formData.email.trim(), mobileNumber: formData.mobileNumber, validMinutes: res.data.validMinutes, resendAfterSeconds: res.data.resendAfterSeconds })
            setShowCode(true)
        }
        catch (err) {
            setError(getErrorMessage(err))
        }

        setBusy(false)
    }

    // Step 2: create the account with the code from the email
    const sendData = async (emailOtp: string) => {
        setError("")
        setBusy(true)

        try {
            await axios.post(API_URL + "/auth/register", {
                fullName: formData.fullName.trim(),
                mobileNumber: formData.mobileNumber,
                email: formData.email.trim(),
                emailOtp: emailOtp,
                dateOfBirth: formData.dateOfBirth,
                pin: formData.pin,
                termsConsent: formData.termsConsent,
            })

            setSuccess("Account created. You can now log in with your mobile number and PIN.")
            setFormData({ fullName: "", mobileNumber: "", email: "", dateOfBirth: "", pin: "", confirmPin: "", termsConsent: false })
            setSent(undefined)
            setShowCode(false)
        }
        catch (err) {
            setError(getErrorMessage(err))
        }

        setBusy(false)
    }


    return (
        <div className="min-h-[calc(100vh/var(--zoom,1))] grid grid-cols-1 lg:grid-cols-[43fr_57fr] gap-4 p-4 bg-cream">
            <BrandPanel />

            <main className="flex flex-col rounded-3xl bg-surface p-6 sm:px-12 sm:py-10">
                <Logo width={200} height={60} className="lg:hidden w-[200px] h-auto" />
                <p className="self-end text-xs font-bold tracking-wide text-muted">CUSTOMER</p>
                <div className="w-full max-w-[560px] m-auto py-6">
                    {
                        (sent && showCode) ? (
                            <EmailCode key={sent.count} email={formData.email.trim()} waitSeconds={sent.resendAfterSeconds} validMinutes={sent.validMinutes} busy={busy} error={error} onSubmit={sendData} onResend={sendCode} onBack={() => {
                                setShowCode(false)
                                setError("")
                            }} />
                        ) : (
                    <div>
                        <h1 className="text-[32px] font-bold leading-tight">Create your account</h1>
                        <p className="text-base text-muted mt-1.5 mb-6">Join your neighborhood marketplace today.</p>

                        <form onSubmit={(e) => {
                            e.preventDefault()

                            if (Validate()) {
                                // same email and number as before: the code is already sent
                                if (sent?.email == formData.email.trim() && sent?.mobileNumber == formData.mobileNumber) {
                                    setError("")
                                    setShowCode(true)
                                }
                                else {
                                    sendCode()
                                }
                            }

                        }}>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                            <div>
                                <label className="label" htmlFor="fullName">Full name</label>
                                <input className="input w-full" type="text" id="fullName" placeholder="Full name as on NID" value={formData.fullName} onChange={(e) => {
                                    setFormData({ ...formData, fullName: e.target.value })
                                }}></input>
                                <span className="error-text">{errorData.fullName}</span>
                            </div>

                            <div>
                                <label className="label" htmlFor="mobileNumber">Mobile number</label>
                                <input className="input w-full" type="text" id="mobileNumber" placeholder="01XXXXXXXXX" value={formData.mobileNumber} onChange={(e) => {
                                    setFormData({ ...formData, mobileNumber: e.target.value })
                                }}></input>
                                <span className="error-text">{errorData.mobileNumber}</span>
                            </div>

                            <div>
                                <label className="label" htmlFor="email">Email</label>
                                <input className="input w-full" type="text" inputMode="email" autoComplete="email" id="email" placeholder="you@example.com" value={formData.email} onChange={(e) => {
                                    setFormData({ ...formData, email: e.target.value })
                                }}></input>
                                <span className="error-text">{errorData.email}</span>
                            </div>

                            <div>
                                <label className="label" htmlFor="dateOfBirth">Date of birth</label>
                                <input className="input w-full" type="date" id="dateOfBirth" value={formData.dateOfBirth} onChange={(e) => {
                                    setFormData({ ...formData, dateOfBirth: e.target.value })
                                }}></input>
                                <span className="error-text">{errorData.dateOfBirth}</span>
                            </div>

                            <div>
                                <label className="label" htmlFor="pin">PIN</label>
                                <input className="input w-full" type="password" id="pin" placeholder="4 to 6 digits" value={formData.pin} onChange={(e) => {
                                    setFormData({ ...formData, pin: e.target.value })
                                }}></input>
                                <span className="error-text">{errorData.pin}</span>
                            </div>

                            <div>
                                <label className="label" htmlFor="confirmPin">Confirm PIN</label>
                                <input className="input w-full" type="password" id="confirmPin" placeholder="Re-enter PIN" value={formData.confirmPin} onChange={(e) => {
                                    setFormData({ ...formData, confirmPin: e.target.value })
                                }}></input>
                                <span className="error-text">{errorData.confirmPin}</span>
                            </div>
                            </div>

                            <label className="flex items-center gap-2.5 mt-5">
                                <input type="checkbox" className="size-4.5 accent-primary" id="termsConsent" checked={formData.termsConsent} onChange={(e) => {
                                    setFormData({ ...formData, termsConsent: e.target.checked })
                                }}></input>
                                I accept the terms and conditions and privacy policy
                            </label>
                            <span className="error-text">{errorData.termsConsent}</span>

                            <input className="btn btn-primary mt-5 w-full" type="submit" disabled={busy} value={(busy) ? "Sending code..." : "Continue"}></input>
                        </form>

                        <Message success={success} error={error} />

                        <p className="text-center text-muted mt-5">Already registered? <Link href="/login" className="link ml-1">Log in</Link></p>
                    </div>
                        )
                    }
                </div>
                <p className="text-center text-xs text-muted">Your information is kept private and secure.</p>
            </main>
        </div>
    )
}
