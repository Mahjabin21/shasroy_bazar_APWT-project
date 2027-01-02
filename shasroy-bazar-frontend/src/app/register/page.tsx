"use client"
import { useState } from "react"
import axios from "axios"
import Link from "next/link"
import Icon from "@/components/Icon"
import { useRouter } from "next/navigation"
import Logo from "@/components/Logo"
import { API_URL } from "@/lib/api"
import { checkNewPin, pinHint } from "@/lib/pinRules"
import useSend from "@/hooks/useSend"
import Message from "@/components/Message"
import SubmitButton from "@/components/SubmitButton"
import PageTitle from "@/components/PageTitle"
import BrandPanel from "@/components/BrandPanel"
import { useToast } from "@/components/Toast"
import VerifyEmail, { type CodeSentData } from "./VerifyEmail"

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


export default function RegisterPage() {

    const router = useRouter()
    const showToast = useToast()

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
    // true shows the PIN as plain text, so the user can check what they typed (S17)
    let [showPin, setShowPin] = useState<boolean>(false)
    // the Confirm PIN box has its own eye, so each box is shown or hidden by itself (S17)
    let [showConfirmPin, setShowConfirmPin] = useState<boolean>(false)
    // filled after the backend emails a code: the page then shows step 2
    let [sent, setSent] = useState<CodeSentData>()
    const { sending, error, send } = useSend()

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

        const pinError = checkNewPin(formData.pin, [formData.mobileNumber], formData.dateOfBirth)
        if (pinError) {
            errorObj.pin = pinError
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

    const sendData = async () => {
        await send(async () => {
            const res = await axios.post<CodeSentData>(API_URL + "/auth/register", {
                fullName: formData.fullName.trim(),
                mobileNumber: formData.mobileNumber,
                email: formData.email.trim(),
                dateOfBirth: formData.dateOfBirth,
                pin: formData.pin,
                termsConsent: formData.termsConsent,
            })

            setSent(res.data)
        })
    }

    const goToLogin = () => {
        showToast("Account created. Log in with your mobile number and PIN.")
        router.push("/login")

        // empty the form: Next.js keeps a visited page in memory
        setSent(undefined)
        setFormData({ fullName: "", mobileNumber: "", email: "", dateOfBirth: "", pin: "", confirmPin: "", termsConsent: false })
    }


    return (
        <div className="min-h-[calc(100vh/var(--zoom,1))] grid grid-cols-1 lg:grid-cols-[43fr_57fr] gap-4 p-4 bg-cream">
            <PageTitle name="Create account" />
            <BrandPanel />

            <main className="flex flex-col rounded-3xl bg-surface p-6 sm:px-12 sm:py-10">
                <Logo width={200} height={60} className="lg:hidden w-[200px] h-auto" />
                <p className="self-end text-xs font-bold tracking-wide text-muted">CUSTOMER</p>
                <div className="w-full max-w-[560px] m-auto py-6">
                    {
                    (sent) ? (
                    <VerifyEmail sent={sent} onVerified={goToLogin} onBack={() => setSent(undefined)} />
                    ) : (
                    <div>
                        <h1 className="text-[32px] font-bold leading-tight">Create your account</h1>
                        <p className="text-base text-muted mt-1.5 mb-6">Join your neighborhood marketplace today.</p>

                        <form onSubmit={(e) => {
                            e.preventDefault()

                            if (Validate()) {
                                sendData()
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
                                <input className="input w-full" type="text" inputMode="email" id="email" placeholder="We will send a code here" value={formData.email} onChange={(e) => {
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
                                <div className="relative">
                                    <input className="input w-full pr-12 [&::-ms-reveal]:hidden" type={(showPin) ? "text" : "password"} id="pin" inputMode="numeric" autoComplete="new-password" maxLength={6} placeholder="6 digits" value={formData.pin} onChange={(e) => {
                                        setFormData({ ...formData, pin: e.target.value })
                                    }}></input>
                                    <button type="button" className="absolute right-3 top-1/2 -translate-y-1/2 flex text-muted cursor-pointer hover:text-primary" aria-label={(showPin) ? "Hide PIN" : "Show PIN"} title={(showPin) ? "Hide PIN" : "Show PIN"} onClick={() => {
                                        setShowPin(!showPin)
                                    }}><Icon name={(showPin) ? "eyeOff" : "eye"} /></button>
                                </div>
                                <span className="text-sm text-muted">{pinHint}</span>
                                <span className="error-text">{errorData.pin}</span>
                            </div>

                            <div>
                                <label className="label" htmlFor="confirmPin">Confirm PIN</label>
                                <div className="relative">
                                    <input className="input w-full pr-12 [&::-ms-reveal]:hidden" type={(showConfirmPin) ? "text" : "password"} id="confirmPin" inputMode="numeric" autoComplete="new-password" maxLength={6} placeholder="Re-enter PIN" value={formData.confirmPin} onChange={(e) => {
                                        setFormData({ ...formData, confirmPin: e.target.value })
                                    }}></input>
                                    <button type="button" className="absolute right-3 top-1/2 -translate-y-1/2 flex text-muted cursor-pointer hover:text-primary" aria-label={(showConfirmPin) ? "Hide PIN" : "Show PIN"} title={(showConfirmPin) ? "Hide PIN" : "Show PIN"} onClick={() => {
                                        setShowConfirmPin(!showConfirmPin)
                                    }}><Icon name={(showConfirmPin) ? "eyeOff" : "eye"} /></button>
                                </div>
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

                            <SubmitButton className="btn btn-primary mt-5 w-full" text="Continue" sending={sending} sendingText="Sending the code..." />
                        </form>

                        <Message error={error} />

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
