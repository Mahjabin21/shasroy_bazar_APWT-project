"use client"
import { useEffect, useState } from "react"
import axios from "axios"
import { API_URL, authHeader, getErrorMessage } from "@/lib/api"
import Message from "@/components/Message"

export type MarketPrice = {
    referenceId: number,
    category: string,
    productName: string | null,
    unit: string,
    marketPrice: string,
    isActive: boolean,
    updatedAt: string,
}

export type DiscountRule = {
    ruleId: number,
    category: string | null,
    discountPercent: string,
    isActive: boolean,
    createdAt: string,
}

export type PriceForm = {
    category: string,
    productName: string,
    unit: string,
    marketPrice: string,
}

export type RuleForm = {
    category: string,
    discountPercent: string,
}


export default function AdminPricingPage() {

    let [prices, setPrices] = useState<MarketPrice[]>([])
    let [rules, setRules] = useState<DiscountRule[]>([])
    let [defaultPercent, setDefaultPercent] = useState<number>(0)
    let [reload, setReload] = useState<number>(0)

    let [priceForm, setPriceForm] = useState<PriceForm>({ category: "", productName: "", unit: "", marketPrice: "" })
    let [ruleForm, setRuleForm] = useState<RuleForm>({ category: "", discountPercent: "75" })

    let [success, setSuccess] = useState<string>("")
    let [error, setError] = useState<string>("")
    let [sending, setSending] = useState<boolean>(false)

    useEffect(() => {
        async function loadData() {
            try {
                const p = await axios.get<MarketPrice[]>(API_URL + "/pricing/market-prices", authHeader())
                setPrices(p.data)

                const r = await axios.get<{ defaultPercentWhenNoRule: number, rules: DiscountRule[] }>(API_URL + "/pricing/discount-rules", authHeader())
                setRules(r.data.rules)
                setDefaultPercent(r.data.defaultPercentWhenNoRule)
            }
            catch (err) {
                setError(getErrorMessage(err))
            }
        }

        loadData()
    }, [reload])

    async function addPrice() {
        setSuccess("")
        setError("")

        if (priceForm.category.trim() == "" || priceForm.unit.trim() == "" || Number(priceForm.marketPrice) <= 0) {
            setError("Category, unit and a market price above 0 are required.")
            return
        }

        const body: Record<string, string | number> = { category: priceForm.category.trim(), unit: priceForm.unit.trim(), marketPrice: Number(priceForm.marketPrice) }
        if (priceForm.productName.trim()) body.productName = priceForm.productName.trim()
        setSending(true)

        try {
            await axios.post(API_URL + "/pricing/market-prices", body, authHeader())
            setSuccess("Market price saved.")
            setPriceForm({ category: "", productName: "", unit: "", marketPrice: "" })
            setReload(reload + 1)
        }
        catch (err) {
            setError(getErrorMessage(err))
        }
        finally {
            setSending(false)
        }
    }

    async function addRule() {
        setSuccess("")
        setError("")

        const discount = Number(ruleForm.discountPercent)

        if (discount < 70 || discount > 80) {
            setError("The discount must be between 70% and 80%.")
            return
        }

        const body: Record<string, string | number> = { discountPercent: discount }
        if (ruleForm.category.trim()) body.category = ruleForm.category.trim()
        setSending(true)

        try {
            await axios.post(API_URL + "/pricing/discount-rules", body, authHeader())
            setSuccess("Discount rule saved.")
            setRuleForm({ category: "", discountPercent: "75" })
            setReload(reload + 1)
        }
        catch (err) {
            setError(getErrorMessage(err))
        }
        finally {
            setSending(false)
        }
    }


    return (
        <div>
            <p className="text-muted mb-6">
                System price = market reference price − discount. Merchants cannot set their own selling price.
                When no rule matches a category, {defaultPercent}% is used.
            </p>

            <Message success={success} error={error} />

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <div className="card p-6">
                    <h2 className="text-xl font-bold mb-3">Market reference prices</h2>

                    <div className="grid grid-cols-2 gap-2 mb-2">
                        <input className="input w-full min-w-0" type="text" placeholder="Category" value={priceForm.category} onChange={(e) => setPriceForm({ ...priceForm, category: e.target.value })}></input>
                        <input className="input w-full min-w-0" type="text" placeholder="Product name (optional)" value={priceForm.productName} onChange={(e) => setPriceForm({ ...priceForm, productName: e.target.value })}></input>
                        <input className="input w-full min-w-0" type="text" placeholder="Unit, e.g. kg" value={priceForm.unit} onChange={(e) => setPriceForm({ ...priceForm, unit: e.target.value })}></input>
                        <input className="input w-full min-w-0" type="number" min="0" step="0.01" placeholder="Market price" value={priceForm.marketPrice} onChange={(e) => setPriceForm({ ...priceForm, marketPrice: e.target.value })}></input>
                    </div>
                    <button className="btn btn-primary" disabled={sending} onClick={addPrice}>Save price</button>

                    <div className="overflow-x-auto mt-4">
                    <table className="table">
                        <thead><tr><th className="py-1">Category</th><th>Product</th><th>Unit</th><th className="text-right">Price</th></tr></thead>
                        <tbody>
                            {
                                prices.map((p) => (
                                    <tr key={p.referenceId}>
                                        <td className="py-1">{p.category}</td><td>{p.productName ?? "any"}</td><td>{p.unit}</td><td className="text-right">Tk {p.marketPrice}</td>
                                    </tr>
                                ))
                            }
                        </tbody>
                    </table>
                    </div>
                </div>

                <div className="card p-6 h-fit">
                    <h2 className="text-xl font-bold mb-3">Discount rules</h2>

                    <div className="flex gap-2 mb-2">
                        <input className="input flex-1 min-w-0" type="text" placeholder="Category (empty = all)" value={ruleForm.category} onChange={(e) => setRuleForm({ ...ruleForm, category: e.target.value })}></input>
                        <input className="input w-24" type="number" min="70" max="80" value={ruleForm.discountPercent} onChange={(e) => setRuleForm({ ...ruleForm, discountPercent: e.target.value })}></input>
                        <span className="self-center">%</span>
                    </div>
                    <button className="btn btn-primary" disabled={sending} onClick={addRule}>Save rule</button>

                    <div className="overflow-x-auto mt-4">
                    <table className="table">
                        <thead><tr><th className="py-1">Category</th><th className="text-right">Discount</th></tr></thead>
                        <tbody>
                            {
                                rules.map((r) => (
                                    <tr key={r.ruleId}>
                                        <td className="py-1">{r.category ?? "all categories"}</td><td className="text-right">{Number(r.discountPercent)}%</td>
                                    </tr>
                                ))
                            }
                        </tbody>
                    </table>
                    </div>
                </div>
            </div>
        </div>
    )
}
