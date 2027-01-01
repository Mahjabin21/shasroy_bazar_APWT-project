"use client"
import { useRef, useState } from "react"
import axios from "axios"
import { API_URL, authHeader } from "@/lib/api"
import { todayDate } from "@/lib/dates"
import { changesToConfirm, PriceChange, pricedText } from "@/lib/marketPrices"
import Message from "@/components/Message"
import SubmitButton from "@/components/SubmitButton"
import useSend from "@/hooks/useSend"
import ConfirmChanges from "./ConfirmChanges"

export type FormData = {
    sourceName: string,
    priceDate: string,
    file: File | null,
}

export type ErrorData =
    {
        sourceName?: string,
        priceDate?: string,
        file?: string,
    }

type ImportResult = {
    saved: number,
    skipped: string[],
    pricedListings: number,
}


// Many prices at once, from a CSV file made from the TCB daily report
export default function ImportPrices({ onSaved }: { onSaved: () => void }) {

    const { sending, error, send, clearError } = useSend()
    const fileInput = useRef<HTMLInputElement>(null)

    let [formData, setFormData] = useState<FormData>({ sourceName: "TCB daily report", priceDate: todayDate(), file: null })
    let [errorData, setErrorData] = useState<ErrorData>({})
    let [changes, setChanges] = useState<PriceChange[]>([])
    let [success, setSuccess] = useState<string>("")

    const Validate = () => {

        const errorObj: ErrorData = {}

        if (formData.sourceName.trim().length == 0) {
            errorObj.sourceName = "Write where the list comes from"
        }

        if (formData.priceDate.length == 0 || formData.priceDate > todayDate()) {
            errorObj.priceDate = "Choose the date on the report, not a day in the future"
        }

        if (formData.file == null) {
            errorObj.file = "Choose a CSV file"
        }
        else if (formData.file.size > 80000) {
            errorObj.file = "The file is too large. Split it into smaller files"
        }

        setErrorData(errorObj)

        return Object.keys(errorObj).length === 0;
    }

    const sendData = async (confirmed: PriceChange[]) => {
        setSuccess("")

        let large: PriceChange[] = []
        let result: ImportResult = { saved: 0, skipped: [], pricedListings: 0 }

        const ok = await send(async () => {
            const body = {
                sourceName: formData.sourceName.trim(),
                priceDate: formData.priceDate,
                csv: await formData.file?.text(),
                confirmedChanges: confirmed.map((c) => ({ line: c.line, lastPrice: c.lastPrice })),
            }

            try {
                const res = await axios.post<ImportResult>(API_URL + "/pricing/market-prices/import", body, authHeader())
                result = res.data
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
            setSuccess(result.saved + ((result.saved == 1) ? " price" : " prices") + " imported." + pricedText(result.pricedListings)
                + ((result.skipped.length > 0) ? " Not changed, because a newer price exists: " + result.skipped.join(", ") + "." : ""))
            setFormData({ ...formData, file: null })
            if (fileInput.current) fileInput.current.value = ""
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
            <h2 className="text-xl font-bold mb-1">Import a price list</h2>
            <p className="text-[13px] text-muted mb-4">
                Make a CSV file from the TCB daily report. The market price is the middle of the lowest and the highest price. <a className="link" href="/price-list-example.csv" download>Download an example</a>
            </p>

            <Message success={success} error={(changes.length == 0) ? error : ""} />
            {
                (changes.length > 0) ? (
                    <ConfirmChanges changes={changes} sending={sending} error={error} onConfirm={() => sendData(changes)} onClose={() => { clearError(); setChanges([]) }} />
                ) : (<></>)
            }

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-3 gap-y-4">
                <div>
                    <label className="label" htmlFor="listSource">Source</label>
                    <input id="listSource" className="input w-full min-w-0" type="text" maxLength={150} value={formData.sourceName} onChange={(e) => setFormData({ ...formData, sourceName: e.target.value })}></input>
                    <span className="error-text">{errorData.sourceName}</span>
                </div>

                <div>
                    <label className="label" htmlFor="listDate">Date on the report</label>
                    <input id="listDate" className="input w-full min-w-0" type="date" max={todayDate()} value={formData.priceDate} onChange={(e) => setFormData({ ...formData, priceDate: e.target.value })}></input>
                    <span className="error-text">{errorData.priceDate}</span>
                </div>

                <div className="sm:col-span-2">
                    <label className="label" htmlFor="listFile">CSV file</label>
                    <input id="listFile" ref={fileInput} className="input w-full min-w-0" type="file" accept=".csv,text/csv" onChange={(e) => setFormData({ ...formData, file: e.target.files?.[0] ?? null })}></input>
                    <span className="error-text">{errorData.file}</span>
                </div>
            </div>

            <SubmitButton text="Import prices" sending={sending} sendingText="Importing..." className="btn btn-primary mt-5" />
        </form>
    )
}
