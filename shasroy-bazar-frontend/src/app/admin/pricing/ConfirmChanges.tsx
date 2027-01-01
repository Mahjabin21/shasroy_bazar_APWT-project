import Modal from "@/components/Modal"
import Message from "@/components/Message"
import { PriceChange } from "@/lib/marketPrices"

interface ConfirmChangesProps {
    changes: PriceChange[],
    sending: boolean,
    error: string,
    onConfirm: () => void,
    onClose: () => void,
}


// The second confirmation for prices that change by more than 30%
export default function ConfirmChanges({ changes, sending, error, onConfirm, onClose }: ConfirmChangesProps) {

    return (
        <Modal title="Large price change" subtitle="These prices change by more than 30%. Check them again. Nothing is saved yet." onClose={onClose}>
            <Message error={error} />

            <ul className="mt-4 max-h-72 overflow-y-auto">
                {
                    changes.map((c) => (
                        <li key={c.line} className="flex flex-wrap justify-between gap-x-6 gap-y-1 border-b border-line last:border-0 py-3">
                            <span className="min-w-0 break-words"><b>{c.productName ?? "Any " + c.category}</b> <span className="text-muted">per {c.unit}</span></span>
                            <span>Tk {c.lastPrice.toFixed(2)} → <b>Tk {c.newPrice.toFixed(2)}</b> <span className="text-danger font-semibold">({(c.changePercent > 0) ? "+" : ""}{c.changePercent}%)</span></span>
                        </li>
                    ))
                }
            </ul>

            <div className="flex flex-wrap justify-end gap-3 mt-6">
                <button type="button" className="btn btn-white" onClick={onClose}>Cancel</button>
                <button type="button" className="btn btn-danger" disabled={sending} onClick={onConfirm}>{(sending) ? "Saving..." : "The prices are right, save"}</button>
            </div>
        </Modal>
    )
}
