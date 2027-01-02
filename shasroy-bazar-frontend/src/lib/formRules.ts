// The rules of the order, payment, refund and purchase limit forms, written once with Zod.
// A schema is a list of rules. z.infer makes the TypeScript type from it, so the type and the rules cannot differ.
// These are the same rules as the backend (the DTO files), and the backend always checks again.

import { z } from "zod"

// The largest number a PostgreSQL integer column can hold
const MAX_INTEGER = 2147483647


// ---------- purchase limit (admin), like set-purchase-limit.dto.ts
export const limitRules = z.object({
    // a string, because an input gives text. The page sends it as a number
    max_quantity: z.string()
        // abort: text that is not a number does not go to the next rules, so it gives one message
        .regex(/^\d+$/, { error: "Write a whole number of at least 1", abort: true })
        .refine((text) => Number(text) >= 1, "Write a whole number of at least 1")
        .refine((text) => Number(text) <= MAX_INTEGER, "Write a number of at most " + MAX_INTEGER),
    period_type: z.enum(["daily", "weekly", "monthly"]),
})
export type LimitForm = z.infer<typeof limitRules>

// the list page also asks for the product
export const productLimitRules = z.object({
    listing_id: z.number().min(1, "Choose a product"),
    ...limitRules.shape,
})
export type ProductLimitForm = z.infer<typeof productLimitRules>


// ---------- demo payment (customer), like simulate-payment.dto.ts
export const payRules = z.object({
    payment_method: z.enum(["bKash", "Nagad", "Card", "Bank Transfer"], "Choose a payment method"),
    simulation_result: z.enum(["success", "failure"], "Choose a test result"),
})
export type PayForm = z.infer<typeof payRules>


// ---------- refund request (customer), like create-refund.dto.ts
export const refundRules = z.object({
    reason: z.string().trim()
        .min(5, "Reason must be at least 5 characters")
        .max(500, "Reason must be at most 500 characters"),
})
export type RefundForm = z.infer<typeof refundRules>


// ---------- note of the admin on a refund, like process-refund.dto.ts
export const refundNoteRules = z.object({
    admin_note: z.string().trim().max(500, "The note must be at most 500 characters"),
})
export type RefundNoteForm = z.infer<typeof refundNoteRules>


// ---------- pickup code (merchant), like confirm-pickup.dto.ts
export const pickupRules = z.object({
    pickup_code: z.string().regex(/^\d{6}$/, "The pickup code must be exactly 6 digits."),
})
export type PickupForm = z.infer<typeof pickupRules>
