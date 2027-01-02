// Run: node checks/form-rules.mjs
import assert from "node:assert/strict"
import { limitRules, payRules, pickupRules, productLimitRules, refundNoteRules, refundRules } from "../src/lib/formRules.ts"
import { paymentMethods } from "../src/lib/payment.ts"

const messages = (rules, form) => (rules.safeParse(form).error?.issues ?? []).map((i) => i.message)

// purchase limit
const wholeNumber = "Write a whole number of at least 1"
for (const good of ["1", "5", "2147483647"]) assert.deepEqual(messages(limitRules, { max_quantity: good, period_type: "daily" }), [])
for (const bad of ["", " ", "0", "-3", "1.5", "1e3", "0x10", "abc", "5 ", "৫"]) assert.deepEqual(messages(limitRules, { max_quantity: bad, period_type: "daily" }), [wholeNumber], bad)
assert.deepEqual(messages(limitRules, { max_quantity: "2147483648", period_type: "daily" }), ["Write a number of at most 2147483647"])
for (const good of ["daily", "weekly", "monthly"]) assert.equal(limitRules.safeParse({ max_quantity: "1", period_type: good }).success, true)
for (const bad of ["", "yearly", "Daily", undefined]) assert.equal(limitRules.safeParse({ max_quantity: "1", period_type: bad }).success, false)
assert.deepEqual(messages(productLimitRules, { listing_id: 0, max_quantity: "", period_type: "daily" }), ["Choose a product", wholeNumber])
assert.deepEqual(messages(productLimitRules, { listing_id: 1, max_quantity: "5", period_type: "daily" }), [])

// demo payment: every method on the page is allowed
for (const m of paymentMethods) assert.deepEqual(messages(payRules, { payment_method: m.value, simulation_result: "success" }), [])
assert.deepEqual(messages(payRules, { payment_method: "bkash", simulation_result: "maybe" }), ["Choose a payment method", "Choose a test result"])

// refund request: spaces around the text do not count
for (const good of ["12345", "  12345  ", "a".repeat(500), " " + "a".repeat(500)]) assert.deepEqual(messages(refundRules, { reason: good }), [])
for (const bad of ["", "1234", "  1234  ", "          "]) assert.deepEqual(messages(refundRules, { reason: bad }), ["Reason must be at least 5 characters"])
assert.deepEqual(messages(refundRules, { reason: "a".repeat(501) }), ["Reason must be at most 500 characters"])

// admin note: may be empty
for (const good of ["", "ok", "a".repeat(500)]) assert.deepEqual(messages(refundNoteRules, { admin_note: good }), [])
assert.deepEqual(messages(refundNoteRules, { admin_note: "a".repeat(501) }), ["The note must be at most 500 characters"])

// pickup code
assert.deepEqual(messages(pickupRules, { pickup_code: "012345" }), [])
for (const bad of ["", "12345", "1234567", "12345a", " 12345", "123456\n", "১২৩৪৫৬"]) assert.deepEqual(messages(pickupRules, { pickup_code: bad }), ["The pickup code must be exactly 6 digits."], bad)

console.log("form rules: all checks passed")
