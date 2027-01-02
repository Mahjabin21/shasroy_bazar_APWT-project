import type { Bar } from "@/lib/dashboardData"

type Props = { title: string, note: string, rows: Bar[], empty: string, money?: boolean }

export default function DashboardBars({ title, note, rows, empty, money = false }: Props) {
    const peak = Math.max(...rows.map(row => row.value), 0)
    const format = new Intl.NumberFormat("en-BD", { minimumFractionDigits: money ? 2 : 0, maximumFractionDigits: 2 })
    return (
        <figure className="card min-w-0 p-5">
            <figcaption>
                <h3 className="card-title">{title}</h3>
                <p className="text-sm text-muted mt-1 mb-4">{note}</p>
            </figcaption>
            {peak === 0 ? <p className="text-muted py-4">{empty}</p> :
                <ul className="space-y-3">
                    {rows.map(({ label, value }) => (
                        <li key={label}>
                            <div className="flex flex-wrap justify-between text-sm gap-x-2">
                                <span>{label}</span>
                                <strong className="tabular-nums">{money && "Tk "}{format.format(value)}</strong>
                            </div>
                            <div aria-hidden="true" className="mt-1 h-2 bg-line rounded-full overflow-hidden">
                                <div className={money ? "bg-gold h-full rounded-full" : "bg-primary h-full rounded-full"}
                                    style={{width: (100 * value / peak) + "%"}} />
                            </div>
                        </li>
                    ))}
                </ul>}
        </figure>
    )
}
