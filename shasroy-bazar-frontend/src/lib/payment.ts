import type { PayForm } from "./formRules"

// Payment methods the backend accepts. The type comes from the form rules, so a wrong name does not compile
export const paymentMethods: { value: PayForm["payment_method"], hint: string }[] = [
    { value: "bKash", hint: "Pay with your bKash wallet" },
    { value: "Nagad", hint: "Pay with your Nagad wallet" },
    { value: "Card", hint: "Debit or credit card" },
    { value: "Bank Transfer", hint: "Bank account transfer" },
]
