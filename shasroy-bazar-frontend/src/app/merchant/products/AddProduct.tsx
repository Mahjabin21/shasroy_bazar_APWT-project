"use client"
import { useState } from "react"
import ExpiryPhoto from "@/components/ExpiryPhoto"
import axios from "axios"
import { API_URL, authHeader, getErrorMessage } from "@/lib/api"
import { Product } from "@/lib/types"
import { todayDate } from "@/lib/dates"
import Message from "@/components/Message"

export type FormData = {
    productName: string,
    category: string,
    description: string,
    // text, so the box starts empty: a real 0 would stay in front of the typed number
    quantityAvailable: string,
    unit: string,
    productPhotoUrl: string,
    expiryDate: string,
    expiryPhotoUrl: string,
    merchantOriginalPrice: string,
     mrp: string,
    mrpPhotoUrl: string,
}

export type ErrorData =
    {
        productName?: string,
        category?: string,
        quantityAvailable?: string,
        unit?: string,
        productPhotoUrl?: string,
        expiryDate?: string,
        expiryPhotoUrl?: string,
        merchantOriginalPrice?: string,
        mrp?: string,
        mrpPhotoUrl?: string,
    }

const emptyForm: FormData = {
    productName: "",
    category: "",
    description: "",
    quantityAvailable: "",
    unit: "",
    productPhotoUrl: "",
    expiryDate: "",
    expiryPhotoUrl: "",
    merchantOriginalPrice: "",
    mrp: "",
    mrpPhotoUrl: "",
}


function isUrl(text: string): boolean {
    return text.startsWith("http://") || text.startsWith("https://")
}


interface AddProductProps {
    onCreated: () => void,
}


export default function AddProduct({ onCreated }: AddProductProps) {

    let [formData, setFormData] = useState<FormData>(emptyForm)
    let [errorData, setErrorData] = useState<ErrorData>({})
    let [created, setCreated] = useState<Product | null>(null)
    let [error, setError] = useState<string>("")
    const [uploading, setUploading] = useState(false)
    let [sending, setSending] = useState<boolean>(false)

    const Validate = () => {

        const errorObj: ErrorData = {}
        const today = todayDate()

        if (formData.productName.trim().length == 0) {
            errorObj.productName = "Product name is required"
        }

        if (formData.category.trim().length == 0) {
            errorObj.category = "Category is required"
        }

        if (Number(formData.quantityAvailable) <= 0) {
            errorObj.quantityAvailable = "Quantity must be more than 0"
        }

        if (formData.unit.trim().length == 0) {
            errorObj.unit = "Unit is required, e.g. kg, litre, pack"
        }

        if (formData.productPhotoUrl && !isUrl(formData.productPhotoUrl)) {
            errorObj.productPhotoUrl = "Photo must be a link starting with http:// or https://"
        }

        if (formData.expiryDate.length == 0) {
            errorObj.expiryDate = "Expiry date is required"
        }
        else if (formData.expiryDate <= today) {
            errorObj.expiryDate = "Expiry date must be in the future"
        }

        if (!isUrl(formData.expiryPhotoUrl)) {
            errorObj.expiryPhotoUrl = "Upload a photo of the printed expiry date"
        }

        if (Number(formData.merchantOriginalPrice) <= 0) {
            errorObj.merchantOriginalPrice = "Price must be more than 0"
        }

        // the MRP and its photo belong together
        if ((formData.mrp || formData.mrpPhotoUrl) && !(Number(formData.mrp) > 0)) {
            errorObj.mrp = "Write the price printed on the pack"
        }

        if ((formData.mrp || formData.mrpPhotoUrl) && !isUrl(formData.mrpPhotoUrl)) {
            errorObj.mrpPhotoUrl = "A photo link of the printed price is required"
        }

        setErrorData(errorObj)

        return Object.keys(errorObj).length === 0;
    }

    const sendData = async () => {
        setSending(true)
        setCreated(null)
        setError("")

        // optional fields are only sent when filled in
        const body: Record<string, string | number> = {
            productName: formData.productName.trim(),
            category: formData.category.trim(),
            quantityAvailable: Number(formData.quantityAvailable),
            unit: formData.unit.trim(),
            expiryDate: formData.expiryDate,
            expiryPhotoUrl: formData.expiryPhotoUrl,
            merchantOriginalPrice: Number(formData.merchantOriginalPrice),
        }
        if (formData.description.trim()) body.description = formData.description.trim()
        if (formData.productPhotoUrl) body.productPhotoUrl = formData.productPhotoUrl
        if (formData.mrp) {
            body.mrp = Number(formData.mrp)
            body.mrpPhotoUrl = formData.mrpPhotoUrl
        }

        try {
            const res = await axios.post<Product>(API_URL + "/products", body, authHeader())
            setCreated(res.data)
            setFormData(emptyForm)
            onCreated()
        }
        catch (err) {
            setError(getErrorMessage(err))
        }
        finally {
            setSending(false)
        }
    }


    return (
        <form className="card p-6" onSubmit={(e) => {
            e.preventDefault()

            if (!uploading && !sending && Validate()) {
                sendData()
            }

        }}>
            <h2 className="text-xl font-bold mb-1">Add product</h2>
            <p className="text-sm text-muted mb-4">An administrator reviews it before customers can see it. The platform sets the selling price.</p>

            {
                (created) ? (
                    <Message success={(created.systemPrice == null) ? (
                        created.productName + " was saved, but it is on hold: there is no market price for it yet. An administrator adds one, and you get a notification."
                    ) : (
                        created.productName + " was submitted for review. System price: Tk " + created.systemPrice + " (your price Tk " + created.merchantOriginalPrice + ")."
                    )} />
                ) : (<></>)
            }
            <Message error={error} />

            <div className="grid grid-cols-2 gap-x-3 gap-y-4">
                <div className="col-span-2">
                    <label className="label">Product name</label>
                    <input className="input w-full" type="text" placeholder="e.g. Fresh apple" value={formData.productName} onChange={(e) => setFormData({ ...formData, productName: e.target.value })}></input>
                    <span className="error-text">{errorData.productName}</span>
                </div>

                <div>
                    <label className="label">Category</label>
                    <input className="input w-full" type="text" placeholder="e.g. Dairy" value={formData.category} onChange={(e) => setFormData({ ...formData, category: e.target.value })}></input>
                    <span className="error-text">{errorData.category}</span>
                </div>

                <div>
                    <label className="label">Unit</label>
                    <input className="input w-full" type="text" placeholder="kg, litre, pack" value={formData.unit} onChange={(e) => setFormData({ ...formData, unit: e.target.value })}></input>
                    <span className="error-text">{errorData.unit}</span>
                </div>

                <div>
                    <label className="label">Price (Tk)</label>
                    <input className="input w-full" type="number" min="0" step="0.01" placeholder="0" value={formData.merchantOriginalPrice} onChange={(e) => setFormData({ ...formData, merchantOriginalPrice: e.target.value })}></input>
                    <span className="error-text">{errorData.merchantOriginalPrice}</span>
                </div>

                <div>
                    <label className="label">Stock qty</label>
                    <input className="input w-full" type="number" min="0" step="0.01" placeholder="0" value={formData.quantityAvailable} onChange={(e) => setFormData({ ...formData, quantityAvailable: e.target.value })}></input>
                    <span className="error-text">{errorData.quantityAvailable}</span>
                </div>

                <div>
                    <label className="label" htmlFor="mrp">Price on the pack, MRP (optional)</label>
                    <input id="mrp" className="input w-full" type="number" min="0" step="0.01" placeholder="Packed goods only" value={formData.mrp} onChange={(e) => setFormData({ ...formData, mrp: e.target.value })}></input>
                    <span className="error-text">{errorData.mrp}</span>
                </div>

                <div>
                    <label className="label" htmlFor="mrpPhotoUrl">MRP photo link (with the MRP)</label>
                    <input id="mrpPhotoUrl" className="input w-full" type="text" placeholder="https://..." value={formData.mrpPhotoUrl} onChange={(e) => setFormData({ ...formData, mrpPhotoUrl: e.target.value })}></input>
                    <span className="error-text">{errorData.mrpPhotoUrl}</span>
                </div>

                <div className="col-span-2">
                    <label className="label">Expiry date</label>
                    <input className="input w-full" type="date" value={formData.expiryDate} onChange={(e) => setFormData({ ...formData, expiryDate: e.target.value })}></input>
                    <span className="error-text">{errorData.expiryDate}</span>
                </div>

                <div className="col-span-2">
                    <ExpiryPhoto value={formData.expiryPhotoUrl} disabled={sending || uploading} busy={setUploading}
                        onPhoto={url => setFormData(old => ({ ...old, expiryPhotoUrl: url }))} />
                    <span className="error-text">{!formData.expiryPhotoUrl && errorData.expiryPhotoUrl}</span>
                </div>

                <div className="col-span-2">
                    <label className="label">Product photo link (optional)</label>
                    <input className="input w-full" type="text" placeholder="https://..." value={formData.productPhotoUrl} onChange={(e) => setFormData({ ...formData, productPhotoUrl: e.target.value })}></input>
                    <span className="error-text">{errorData.productPhotoUrl}</span>
                </div>

                <div className="col-span-2">
                    <label className="label">Description (optional)</label>
                    <textarea className="input w-full" rows={3} placeholder="Origin, size, storage notes..." value={formData.description} onChange={(e) => setFormData({ ...formData, description: e.target.value })}></textarea>
                </div>
            </div>

            <input className="btn btn-primary w-full mt-5" type="submit" disabled={sending || uploading} value={(sending) ? "Sending..." : "Publish product"}></input>
        </form>
    )
}
