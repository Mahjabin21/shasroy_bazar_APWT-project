import { createHash, randomUUID } from "node:crypto"

const limit = 3 * 1024 * 1024
const signatures: Record<string, number[]> = {
    "image/jpeg": [255, 216, 255],
    "image/png": [137, 80, 78, 71, 13, 10, 26, 10],
}

function fail(status: number, message: string) {
    return Response.json({ message }, { status })
}

// Accept a single raw image. Nest checks the merchant role before we read the body.
export async function POST(request: Request) {
    const token = request.headers.get("authorization")
    if (!token?.startsWith("Bearer ")) return fail(401, "Sign in as a merchant.")
    const type = request.headers.get("content-type") ?? ""
    if (!Object.hasOwn(signatures, type)) return fail(415, "Choose a JPEG or PNG image.")
    if (Number(request.headers.get("content-length")) > limit) return fail(413, "Choose a photo up to 3 MB.")
    const { CLOUDINARY_CLOUD_NAME: cloud, CLOUDINARY_API_KEY: key, CLOUDINARY_API_SECRET: secret } = process.env
    if (!cloud || !key || !secret) return fail(503, "Photo storage is not configured. Contact the administrator.")

    try {
        const base = process.env.EXPIRY_API_URL || process.env.NEXT_PUBLIC_API_URL || "http://localhost:3000"
        const profile = await fetch(base.replace(/\/+$/, "") + "/merchants/profile", {
            headers: { Authorization: token }, cache: "no-store", redirect: "error", signal: AbortSignal.timeout(10000),
        })
        if (profile.status >= 500) return fail(503, "Merchant verification is unavailable. Try again.")
        if (!profile.ok || !(await profile.json()).merchant) return fail(403, "Sign in with a merchant account.")

        const reader = request.body?.getReader()
        if (!reader) return fail(400, "Select an image first.")
        const parts: Uint8Array<ArrayBuffer>[] = []
        let size = 0
        while (true) {
            const { done, value } = await reader.read()
            if (done) break
            size += value.length
            if (size > limit) {
                await reader.cancel()
                return fail(413, "Choose a photo up to 3 MB.")
            }
            parts.push(new Uint8Array(value))
        }
        const image = new Blob(parts, { type })
        const header = new Uint8Array(await image.slice(0, 8).arrayBuffer())
        if (!signatures[type].every((byte, i) => header[i] === byte)) return fail(415, "Invalid image. Choose another JPEG or PNG.")

        const params = {
            allowed_formats: "jpg,png", public_id: "expiry/" + randomUUID(),
            timestamp: String(Math.floor(Date.now() / 1000)),
        }
        const payload = Object.entries(params).map(([k, v]) => k + "=" + v).join("&")
        const form = new FormData()
        for (const [k, v] of Object.entries(params)) form.set(k, v)
        form.set("signature", createHash("sha256").update(payload + secret).digest("hex"))
        form.set("api_key", key)
        form.set("file", image, type === "image/png" ? "expiry.png" : "expiry.jpg")
        const result = await fetch("https://api.cloudinary.com/v1_1/" + encodeURIComponent(cloud) + "/image/upload", {
            method: "POST", body: form, signal: AbortSignal.timeout(25000),
        })
        if (!result.ok) return fail(502, "Upload failed. Check the photo and try again.")
        const { secure_url: url } = await result.json()
        if (typeof url !== "string" || !url.startsWith("https://res.cloudinary.com/")) return fail(502, "Missing photo URL. Retry.")
        return Response.json({ url })
    } catch {
        return fail(503, "Cannot upload right now. Try again.")
    }
}
