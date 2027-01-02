"use client"
import { Suspense, useEffect, useState } from "react"
import axios from "axios"
import Link from "next/link"
import Logo from "@/components/Logo"
import { useSearchParams } from "next/navigation"
import { API_URL, authHeader } from "@/lib/api"
import { getRole, getToken, openAfterLoginChange, saveLogin, Role } from "@/lib/auth"
import { MerchantApplication } from "@/lib/types"
import useSend from "@/hooks/useSend"
import Message from "@/components/Message"
import SubmitButton from "@/components/SubmitButton"
import LogoHeader from "@/components/LogoHeader"
import PageTitle from "@/components/PageTitle"
import BrandPanel from "@/components/BrandPanel"
import Icon from "@/components/Icon"

export type FormData = {
    role: Role,
    mobileNumber: string,
    pin: string,
    email: string,
    password: string,
}

export type ErrorData =
    {
        mobileNumber?: string,
        pin?: string,
        email?: string,
        password?: string,
    }

type LoginResponse = {
    message: string,
    accessToken: string,
    merchant?: {
        merchantId: number,
        businessName: string,
    },
}


const titles: Record<Role, { title: string, text: string }> = {
    user: { title: "Welcome back!", text: "Log in to continue shopping." },
    merchant: { title: "Log in to your store", text: "Manage products, orders and offers for your zone." },
    admin: { title: "Admin sign in", text: "Verify, monitor and control the Shasroy Bazar platform." },
}


// The menu opens this page with ?as=merchant or ?as=user to switch between the two accounts of one person
export default function LoginPage() {
    return (
        <>
            <PageTitle name="Log in" />
            <Suspense>
                <LoginStart />
            </Suspense>
        </>
    )
}


function LoginStart() {

    const as = useSearchParams().get("as")

    // a new key starts the form again when the address changes
    return (
        <LoginForm key={as} startRole={(as == "merchant") ? "merchant" : "user"} />
    )
}


function LoginForm({ startRole }: { startRole: Role }) {

    const { sending, error, send, clearError } = useSend()

    let [formData, setFormData] = useState<FormData>({
        role: startRole,
        mobileNumber: "",
        pin: "",
        email: "",
        password: "",
    })

    let [errorData, setErrorData] = useState<ErrorData>({})
    // true shows the PIN (or the admin password) as plain text, so the user can check what they typed (S17)
    let [showPin, setShowPin] = useState<boolean>(false)

    // switching from the customer account: the store number is filled in, the PIN never is
    useEffect(() => {
        async function loadStoreNumber() {
            try {
                const res = await axios.get<{ application: MerchantApplication | null }>(API_URL + "/merchants/application", authHeader())
                const store = res.data.application
                if (store?.hasStoreLogin) {
                    setFormData((old) => ({ ...old, mobileNumber: store.contactPhone }))
                }
            }
            catch {
                // the number can still be typed
            }
        }

        if (startRole == "merchant" && getRole() == "user") {
            loadStoreNumber()
        }
    }, [startRole])

    const Validate = () => {

        const errorObj: ErrorData = {}

        if (formData.role == "admin") {
            if (formData.email.trim().length == 0) {
                errorObj.email = "Email is required"
            }
            else if (!formData.email.includes("@")) {
                errorObj.email = "Enter a valid email"
            }

            if (formData.password.length == 0) {
                errorObj.password = "Password is required"
            }
        }
        else {
            if (!/^01\d{9}$/.test(formData.mobileNumber)) {
                errorObj.mobileNumber = "Enter an 11-digit Bangladeshi number starting with 01"
            }

            if (formData.role == "merchant") {
                if (!/^\d{6}$/.test(formData.pin)) {
                    errorObj.pin = "Merchant PIN is 6 digits"
                }
            }
            else if (!/^\d{4,6}$/.test(formData.pin)) {
                errorObj.pin = "PIN must be 4 to 6 digits"
            }
        }

        setErrorData(errorObj)

        return Object.keys(errorObj).length === 0;
    }

    const sendData = async () => {

        // someone who switches is still logged in to the other account
        const oldToken = getToken()

        const ok = await send(async () => {
            if (formData.role == "admin") {
                const res = await axios.post<LoginResponse>(API_URL + "/auth/admin-login", {
                    email: formData.email.trim(),
                    password: formData.password,
                })
                saveLogin(res.data.accessToken, "admin", formData.email.trim())
            }
            else if (formData.role == "merchant") {
                const res = await axios.post<LoginResponse>(API_URL + "/auth/merchant-login", {
                    mobileNumber: formData.mobileNumber,
                    pin: formData.pin,
                })
                saveLogin(res.data.accessToken, "merchant", res.data.merchant?.businessName ?? formData.mobileNumber)
            }
            else {
                const res = await axios.post<LoginResponse>(API_URL + "/auth/login", {
                    mobileNumber: formData.mobileNumber,
                    pin: formData.pin,
                })
                saveLogin(res.data.accessToken, "user", formData.mobileNumber)
            }
        })

        if (!ok) {
            return
        }

        // Next.js keeps a visited page in memory, so the PIN and password are cleared
        setFormData({ ...formData, pin: "", password: "" })

        if (oldToken) {
            // the old login stops working; if this fails, it ends by itself within a day
            axios.post(API_URL + "/auth/logout", {}, authHeader(oldToken)).catch(() => { })
        }

        openAfterLoginChange((formData.role == "admin") ? "/admin" : (formData.role == "merchant") ? "/merchant" : "/customer")
    }

    const roles: { value: Role, label: string }[] = [
        { value: "user", label: "Customer login" },
        { value: "merchant", label: "Merchant login" },
        { value: "admin", label: "Admin login" },
    ]


    // the same form is used in both layouts below
    const form = (
        <>
            <form onSubmit={(e) => {
                e.preventDefault()

                if (Validate()) {
                    sendData()
                }

            }}>
                {
                    (formData.role == "admin") ? (
                        <>
                            <label className="label" htmlFor="email">Admin email</label>
                            <input className="input w-full" type="email" id="email" placeholder="admin@shasroy.com" value={formData.email} onChange={(e) => {
                                setFormData({ ...formData, email: e.target.value })
                            }}></input>
                            <span className="error-text">{errorData.email}</span>

                            <label className="label mt-5" htmlFor="password">Password</label>
                            <div className="relative">
                                <input className="input w-full pr-12 [&::-ms-reveal]:hidden" type={(showPin) ? "text" : "password"} id="password" value={formData.password} onChange={(e) => {
                                    setFormData({ ...formData, password: e.target.value })
                                }}></input>
                                <button type="button" className="absolute right-3 top-1/2 -translate-y-1/2 flex text-muted cursor-pointer hover:text-primary" aria-label={(showPin) ? "Hide password" : "Show password"} title={(showPin) ? "Hide password" : "Show password"} onClick={() => {
                                    setShowPin(!showPin)
                                }}><Icon name={(showPin) ? "eyeOff" : "eye"} /></button>
                            </div>
                            <span className="error-text">{errorData.password}</span>
                        </>
                    ) : (
                        <>
                            <label className="label" htmlFor="mobileNumber">{(formData.role == "merchant") ? "Store mobile number" : "Mobile number"}</label>
                            <input className="input w-full" type="text" id="mobileNumber" placeholder="01XXXXXXXXX" value={formData.mobileNumber} onChange={(e) => {
                                setFormData({ ...formData, mobileNumber: e.target.value })
                            }}></input>
                            <span className="error-text">{errorData.mobileNumber}</span>

                            <label className="label mt-5" htmlFor="pin">{(formData.role == "merchant") ? "Merchant PIN" : "PIN"}</label>
                            <div className="relative">
                                <input className="input w-full pr-12 [&::-ms-reveal]:hidden" type={(showPin) ? "text" : "password"} id="pin" placeholder={(formData.role == "merchant") ? "6 digits" : "4 to 6 digits"} value={formData.pin} onChange={(e) => {
                                    setFormData({ ...formData, pin: e.target.value })
                                }}></input>
                                <button type="button" className="absolute right-3 top-1/2 -translate-y-1/2 flex text-muted cursor-pointer hover:text-primary" aria-label={(showPin) ? "Hide PIN" : "Show PIN"} title={(showPin) ? "Hide PIN" : "Show PIN"} onClick={() => {
                                    setShowPin(!showPin)
                                }}><Icon name={(showPin) ? "eyeOff" : "eye"} /></button>
                            </div>
                            <span className="error-text">{errorData.pin}</span>
                            <p className="text-right mt-2"><Link href={"/forgot-pin?as=" + formData.role} className="link">Forgot PIN?</Link></p>
                        </>
                    )
                }

                <SubmitButton className="btn btn-primary mt-6 w-full" text={(formData.role == "admin") ? "Sign in to admin panel" : "Log in"} sending={sending} sendingText="Logging in..." />
            </form>

            <Message error={error} />

            {
                (formData.role == "merchant") ? (
                    <p className="rounded-[10px] bg-mint-soft border border-mint-line text-sm text-muted p-3.5 mt-5">Use your store number and merchant PIN, not the ones of your customer account. This works after an administrator approves your store. No store yet, or no merchant PIN? Log in as a customer and open <b>Become a Merchant</b>.</p>
                ) : (formData.role == "admin") ? (
                    <p className="rounded-[10px] bg-mint-soft border border-mint-line text-sm text-muted p-3.5 mt-5">Admin access is restricted.</p>
                ) : (
                    <p className="text-center text-muted mt-5">New to Shasroy Bazar? <Link href="/register" className="link ml-1">Create an account</Link></p>
                )
            }

            <div className="flex flex-wrap justify-center gap-6 mt-6">
                {
                    roles.filter((r) => r.value != formData.role).map((r) => (
                        <button key={r.value} type="button" className="link" onClick={() => {
                            setFormData({ ...formData, role: r.value, mobileNumber: "", pin: "" })
                            setErrorData({})
                            clearError()
                        }}>{r.label}</button>
                    ))
                }
            </div>
        </>
    )

    // customer: green panel on the left, form on the right
    if (formData.role == "user") {
        return (
            <div className="min-h-[calc(100vh/var(--zoom,1))] grid grid-cols-1 lg:grid-cols-[43fr_57fr] gap-4 p-4 bg-cream">
                <BrandPanel />

                <main className="glass-card flex flex-col p-6 sm:px-12 sm:py-10">
                    <Logo width={200} height={60} className="lg:hidden w-[200px] h-auto" />
                    <p className="self-end text-xs font-bold tracking-wide text-muted">CUSTOMER</p>
                    <div className="w-full max-w-[560px] m-auto py-6">
                        <h1 className="text-[38px] font-bold leading-tight">{titles.user.title}</h1>
                        <p className="text-base text-muted mt-1.5 mb-6">{titles.user.text}</p>
                        {form}
                    </div>
                    <p className="text-center text-xs text-muted">© 2026 Shasroy Bazar</p>
                </main>
            </div>
        )
    }

    // merchant and administrator: logo strip and one card
    return (
        <div className="min-h-[calc(100vh/var(--zoom,1))] flex flex-col">
            <LogoHeader />

            <main className="flex-1 flex items-center justify-center px-4 py-10">
                <div className="glass-card glass-card-cream w-full max-w-[560px] p-6 sm:p-12">
                    <div className="flex items-center gap-3 mb-5">
                        {
                            (formData.role == "admin") ? (
                                <span className="size-12 rounded-[10px] bg-mint text-primary flex items-center justify-center"><Icon name="shield" size={24} /></span>
                            ) : (<></>)
                        }
                        <span className="rounded-full bg-gold-tint text-gold-text text-xs font-semibold px-3.5 py-1.5">{(formData.role == "admin") ? "ADMINISTRATOR" : "MERCHANT"}</span>
                    </div>
                    <h1 className="text-[28px] font-bold leading-tight">{titles[formData.role].title}</h1>
                    <p className="text-base text-muted mb-6">{titles[formData.role].text}</p>
                    {form}
                </div>
            </main>
        </div>
    )
}
