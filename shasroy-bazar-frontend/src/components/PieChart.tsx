import Link from "next/link"
import { statusColor, statusLabel } from "@/lib/chartColors"


interface PieChartProps {
    title: string,
    counts: Record<string, number>,
    href?: string,
}


// Point on the edge of the circle. part is 0 at the top and 1 after a full turn.
function point(part: number): string {
    const angle = part * 2 * Math.PI
    return (100 + 96 * Math.sin(angle)).toFixed(2) + " " + (100 - 96 * Math.cos(angle)).toFixed(2)
}


// Pie chart drawn with a plain SVG, with the numbers next to it
export default function PieChart({ title, counts, href }: PieChartProps) {

    const entries = Object.entries(counts).map(([name, value]) => ({ name: name, value: Number(value) })).filter((e) => e.value > 0).sort((a, b) => b.value - a.value)
    const total = entries.reduce((sum, e) => sum + e.value, 0)

    // where each slice starts and ends
    const slices = entries.map((e, index) => {
        const before = entries.slice(0, index).reduce((sum, x) => sum + x.value, 0)
        return { ...e, start: before / total, end: (before + e.value) / total }
    })

    return (
        <section className="card p-6">
            <div className="flex items-center justify-between gap-3 mb-4">
                <h3 className="card-title">{title}</h3>
                {(href) ? (<Link href={href} className="link text-[13px]">Open</Link>) : (<></>)}
            </div>

            {
                (total == 0) ? (
                    <div className="flex items-center gap-6">
                        <span className="size-36 shrink-0 rounded-full border-2 border-dashed border-line"></span>
                        <p className="text-muted">No data yet.</p>
                    </div>
                ) : (
                    // the list moves under the pie when the card is narrow
                    <div className="flex flex-wrap items-center justify-center gap-x-6 gap-y-4">
                        <svg viewBox="0 0 200 200" className="size-36 shrink-0" role="img" aria-label={title + ": " + slices.map((s) => statusLabel(s.name) + " " + s.value).join(", ")}>
                            {
                                slices.map((s) => (
                                    (s.end - s.start == 1) ? (
                                        <circle key={s.name} cx="100" cy="100" r="96" style={{ fill: statusColor(s.name) }}>
                                            <title>{statusLabel(s.name) + ": " + s.value + " (100%)"}</title>
                                        </circle>
                                    ) : (
                                        <path key={s.name} style={{ fill: statusColor(s.name), stroke: "var(--color-surface)" }} strokeWidth="3" className="hover:opacity-80"
                                            d={"M 100 100 L " + point(s.start) + " A 96 96 0 " + ((s.end - s.start > 0.5) ? 1 : 0) + " 1 " + point(s.end) + " Z"}>
                                            <title>{statusLabel(s.name) + ": " + s.value + " (" + Math.round(s.value / total * 100) + "%)"}</title>
                                        </path>
                                    )
                                ))
                            }
                        </svg>

                        <ul className="flex-1 min-w-48">
                            {
                                slices.map((s) => (
                                    <li key={s.name} className="flex items-center gap-2 py-1">
                                        <span className="size-3 shrink-0 rounded-sm" style={{ background: statusColor(s.name) }}></span>
                                        <span>{statusLabel(s.name)}</span>
                                        <span className="ml-auto font-bold">{s.value}</span>
                                        <span className="w-10 text-right text-[13px] text-muted">{Math.round(s.value / total * 100)}%</span>
                                    </li>
                                ))
                            }
                            <li className="flex border-t border-line mt-1 pt-2 text-muted"><span>Total</span><span className="ml-auto font-bold text-ink mr-12">{total}</span></li>
                        </ul>
                    </div>
                )
            }
        </section>
    )

}
