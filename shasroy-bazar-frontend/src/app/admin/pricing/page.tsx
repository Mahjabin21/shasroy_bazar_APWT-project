"use client"
import Pagination from "@/components/Pagination"
import usePages from "@/hooks/usePages"
import { useEffect, useState } from "react"
import axios from "axios"
import { API_URL, authHeader, getErrorMessage } from "@/lib/api"
import Message from "@/components/Message"
import useFetch from "@/hooks/useFetch"
import { MarketPrice, PickedProduct } from "@/lib/marketPrices"
import PriceForm from "./PriceForm"
import ImportPrices from "./ImportPrices"
import PriceTable from "./PriceTable"
import HeldListings, { HeldListing } from "./HeldListings"

export type DiscountRule = {
    ruleId: number,
    category: string | null,
    discountPercent: string,
    isActive: boolean,
    createdAt: string,
}

export type RuleForm = {
    category: string,
    discountPercent: string,
}


export default function AdminPricingPage() {

    const priceList = useFetch<MarketPrice[]>("/pricing/market-prices")
    const pendingList = useFetch<{ products: HeldListing[] }>("/administrator/products/pending")
    const held = (pendingList.data?.products ?? []).filter((p) => p.systemPrice == null && p.listingStatus != "REMOVED")

    // a new number gives the price form its new starting values
    let [picked, setPicked] = useState<PickedProduct>({ category: "", productName: "", unit: "", marketPrice: "" })
    let [pickCount, setPickCount] = useState<number>(0)

    let [rules, setRules] = useState<DiscountRule[]>([])
    let [defaultPercent, setDefaultPercent] = useState<number>(0)
    let [reload, setReload] = useState<number>(0)

    let [ruleForm, setRuleForm] = useState<RuleForm>({
    category: "",
    discountPercent: "75"
})

    let [success, setSuccess] = useState<string>("")
    let [error, setError] = useState<string>("")
    let [sending, setSending] = useState<boolean>(false)

    const [loading, setLoading] = useState(true)
    useEffect(() => {
        let active = true
        async function loadData() {
            try {
                const r = await axios.get<{ defaultPercentWhenNoRule: number, rules: DiscountRule[] }>(API_URL + "/pricing/discount-rules", authHeader())
                setRules(r.data.rules)
                setDefaultPercent(r.data.defaultPercentWhenNoRule)
            }
            catch (err) {
                setError(getErrorMessage(err))
            }
        }

        void loadData().finally(() => { if (active) setLoading(false) })
        return () => { active = false }
    }, [reload])

    // fills in the price form and moves to it
    function pick(product: PickedProduct) {
        setPicked(product)
        setPickCount(pickCount + 1)
        document.getElementById("price-form")?.scrollIntoView()
    }

    function priceSaved() {
        priceList.reload()
        pendingList.reload()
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


    const pager = usePages(rules, 10)

    return (
        <div>
            <div className="overflow-x-auto mb-3"><Pagination page={pager.page} totalPages={pager.totalPages} onChange={pager.setPage} /></div>
            {loading && <p role="status">Loading...</p>}
            <p className="text-muted mb-6">
                System price = market price − discount. The price printed on the pack (MRP) is used first, then the market price below.
                Without a price the listing waits. Merchants cannot set their own selling price.
                When no rule matches a category, {defaultPercent}% is used.
            </p>

            <Message success={success} error={error || pendingList.error} />

            <HeldListings listings={held} onPick={pick} />

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <div id="price-form" className="scroll-mt-28">
                    <PriceForm key={pickCount} picked={picked} onSaved={priceSaved} />
                </div>

                <div className="grid grid-cols-1 gap-6 h-fit">
                    <ImportPrices onSaved={priceSaved} />

                    <div className="card p-6">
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
                                    pager.shown.map((r) => (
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

            <div className="mt-6">
                <PriceTable prices={priceList.data ?? []} loading={priceList.loading} error={priceList.error} onRetry={priceList.reload} onPick={pick} />
            </div>
        </div>
    )
}
