"use client"
import { useState } from "react"
import axios from "axios"
import { API_URL, authHeader } from "@/lib/api"
import { todayDate } from "@/lib/dates"
import { changesToConfirm, PickedProduct, PriceChange, pricedText } from "@/lib/marketPrices"
import Message from "@/components/Message"
import SubmitButton from "@/components/SubmitButton"
import { useToast } from "@/components/Toast"
import useSend from "@/hooks/useSend"
import ConfirmChanges from "./ConfirmChanges"

export type FormData = {
    category: string,
    productName: string,
    unit: string,
    marketPrice: string,
    sourceName: string,
    priceDate: string,
}

export type ErrorData =
    {
        category?: string,
        unit?: string,
        marketPrice?: string,
        sourceName?: string,
        priceDate?: string,
    }

interface PriceFormProps {
    picked: PickedProduct,
    onSaved: () => void,
}


// One market price typed by an admin
export default function PriceForm({ picked, onSaved }: PriceFormProps) {

    const showToast = useToast()
    const { sending, error, send, clearError } = useSend()

    let [formData, setFormData] = useState<FormData>({ ...picked, sourceName: "", priceDate: todayDate() })
    let [errorData, setErrorData] = useState<ErrorData>({})
    let [changes, setChanges] = useState<PriceChange[]>([])

    const Validate = () => {

        const errorObj: ErrorData = {}

        if (formData.category.trim().length == 0) {
            errorObj.category = "Category is required"
        }

        if (formData.unit.trim().length == 0) {
            errorObj.unit = "Unit is required, e.g. kg"
        }

        if (!(Number(formData.marketPrice) > 0)) {
            errorObj.marketPrice = "Price must be more than 0"
        }

        if (formData.sourceName.trim().length == 0) {
            errorObj.sourceName = "Write where the price comes from"
        }

        if (formData.priceDate.length == 0 || formData.priceDate > todayDate()) {
            errorObj.priceDate = "Choose today or an earlier day"
        }

        setErrorData(errorObj)

        return Object.keys(errorObj).length === 0;
    }

    const sendData = async (confirmed: PriceChange[]) => {
        const body: Record<string, string | number> = {
            category: formData.category.trim(),
            unit: formData.unit.trim(),
            marketPrice: Number(formData.marketPrice),
            sourceName: formData.sourceName.trim(),
            priceDate: formData.priceDate,
        }
        if (formData.productName.trim()) body.productName = formData.productName.trim()
        if (confirmed.length > 0) body.confirmedLastPrice = confirmed[0].lastPrice

        let large: PriceChange[] = []
        let priced: number = 0

        const ok = await send(async () => {
            try {
                const res = await axios.post<{ pricedListings: number }>(API_URL + "/pricing/market-prices", body, authHeader())
                priced = res.data.pricedListings
            }
            catch (err) {
                large = changesToConfirm(err)
                if (large.length == 0) throw err
            }
        })

        if (ok) {
            setChanges(large)
        }

        if (ok && large.length == 0) {
            showToast("Market price saved." + pricedText(priced))
            setFormData({ ...formData, category: "", productName: "", unit: "", marketPrice: "" })
            onSaved()
        }
    }


    return (
        <form className="card p-6" onSubmit={(e) => {
            e.preventDefault()

            if (Validate()) {
                sendData([])
            }

        }}>
            <h2 className="text-xl font-bold mb-1">Add one market price</h2>
            <p className="text-[13px] text-muted mb-4">A new price for the same product replaces the last one.</p>

            {(changes.length == 0) ? (<Message error={error} />) : (<></>)}
            {
                (changes.length > 0) ? (
                    <ConfirmChanges changes={changes} sending={sending} error={error} onConfirm={() => sendData(changes)} onClose={() => { clearError(); setChanges([]) }} />
                ) : (<></>)
            }

            <div className="grid grid-cols-2 gap-x-3 gap-y-4">
                <div>
                    <label className="label" htmlFor="category">Category</label>
                    <input id="category" className="input w-full min-w-0" type="text" maxLength={100} placeholder="e.g. Grains" value={formData.category} onChange={(e) => setFormData({ ...formData, category: e.target.value })}></input>
                    <span className="error-text">{errorData.category}</span>
                </div>

                <div>
                    <label className="label" htmlFor="unit">Unit</label>
                    <input id="unit" className="input w-full min-w-0" type="text" maxLength={30} placeholder="e.g. kg" value={formData.unit} onChange={(e) => setFormData({ ...formData, unit: e.target.value })}></input>
                    <span className="error-text">{errorData.unit}</span>
                </div>

                <div className="col-span-2">
                    <label className="label" htmlFor="productName">Product name (empty = every product of this category)</label>
                    <input id="productName" className="input w-full min-w-0" type="text" maxLength={150} placeholder="e.g. Basmati Rice" value={formData.productName} onChange={(e) => setFormData({ ...formData, productName: e.target.value })}></input>
                </div>

                <div>
                    <label className="label" htmlFor="marketPrice">Market price (Tk)</label>
                    <input id="marketPrice" className="input w-full min-w-0" type="number" min="0" step="0.01" value={formData.marketPrice} onChange={(e) => setFormData({ ...formData, marketPrice: e.target.value })}></input>
                    <span className="error-text">{errorData.marketPrice}</span>
                </div>

                <div>
                    <label className="label" htmlFor="priceDate">Date of the price</label>
                    <input id="priceDate" className="input w-full min-w-0" type="date" max={todayDate()} value={formData.priceDate} onChange={(e) => setFormData({ ...formData, priceDate: e.target.value })}></input>
                    <span className="error-text">{errorData.priceDate}</span>
                </div>

                <div className="col-span-2">
                    <label className="label" htmlFor="sourceName">Source</label>
                    <input id="sourceName" className="input w-full min-w-0" type="text" maxLength={150} placeholder="e.g. Shop visit, Karwan Bazar" value={formData.sourceName} onChange={(e) => setFormData({ ...formData, sourceName: e.target.value })}></input>
                    <span className="error-text">{errorData.sourceName}</span>
                </div>
            </div>

            <SubmitButton text="Save price" sending={sending} className="btn btn-primary mt-5" />
        </form>
    )
}
