
interface BarChartProps {
    title: string,
    text?: string,
    bars: { label: string, value: number }[],
    unit?: string,
}


// Upright bars, for example orders per day
export default function BarChart({ title, text, bars, unit }: BarChartProps) {

    const max = Math.max(...bars.map((b) => b.value), 1)
    const isEmpty = bars.every((b) => b.value == 0)

    // 1500 -> "1,500", 12.5 -> "12.5"
    function show(value: number): string {
        return value.toLocaleString("en-US", { maximumFractionDigits: 2 })
    }

    return (
        <section className="card p-6">
            <h3 className="card-title">{title}</h3>
            <p className="text-[13px] text-muted mb-4">{(isEmpty) ? "No data yet." : text}</p>

            <div className="flex items-end gap-1 sm:gap-2 h-72 border-b border-line">
                {
                    bars.map((b) => (
                        <div key={b.label} title={b.label + ": " + ((unit) ? unit + " " : "") + show(b.value)} className="group flex-1 min-w-0 h-full flex flex-col items-center justify-end">
                            {(b.value > 0) ? (<span className="text-[10px] sm:text-xs font-bold mb-1 whitespace-nowrap">{show(b.value)}</span>) : (<></>)}
                            {/* 88% leaves room for the number above the tallest bar */}
                            <span className="w-full max-w-11 rounded-t-[4px] bg-primary group-hover:bg-primary-dark" style={{ height: b.value / max * 88 + "%" }}></span>
                        </div>
                    ))
                }
            </div>
            <div className="flex gap-1 sm:gap-2 mt-2">
                {
                    bars.map((b) => (
                        <span key={b.label} className="flex-1 min-w-0 flex justify-center text-[11px] sm:text-xs leading-tight text-muted"><span className="w-min text-center">{b.label}</span></span>
                    ))
                }
            </div>
        </section>
    )

}
