import { Order } from "@/lib/types"


// Line chart of paid sales for the last 14 days, drawn with a plain SVG
export default function SalesChart({ orders }: { orders: Order[] }) {

    const paid = orders.filter((o) => ["Confirmed", "Preparing", "Ready for Pickup", "Picked Up"].includes(o.order_status))

    let days: { label: string, total: number }[] = []

    for (let i = 13; i >= 0; i--) {
        const day = new Date()
        day.setDate(day.getDate() - i)

        const total = paid
            .filter((o) => new Date(o.order_created_at).toDateString() == day.toDateString())
            .reduce((sum, o) => sum + Number(o.total_amount), 0)

        days.push({ label: day.toLocaleDateString("en-GB", { day: "numeric", month: "short" }), total: total })
    }

    const max = Math.max(...days.map((d) => d.total), 1)
    const points = days.map((d, index) => (index * 1000 / 13) + "," + (220 - d.total / max * 190))

    return (
        <div>
            <svg viewBox="0 0 1000 225" preserveAspectRatio="none" className="w-full h-56" role="img" aria-label={"Sales per day, highest day Tk " + max.toFixed(0)}>
                <line x1="0" x2="1000" y1="30" y2="30" className="stroke-line" vectorEffect="non-scaling-stroke" />
                <line x1="0" x2="1000" y1="93" y2="93" className="stroke-line" vectorEffect="non-scaling-stroke" />
                <line x1="0" x2="1000" y1="156" y2="156" className="stroke-line" vectorEffect="non-scaling-stroke" />
                <polygon points={"0,225 " + points.join(" ") + " 1000,225"} className="fill-mint" />
                <polyline points={points.join(" ")} fill="none" strokeWidth="3" className="stroke-primary" vectorEffect="non-scaling-stroke" />
            </svg>

            <div className="flex justify-between text-xs text-muted mt-2">
                <span>{days[0].label}</span>
                <span>{days[4].label}</span>
                <span>{days[9].label}</span>
                <span>{days[13].label}</span>
            </div>
        </div>
    )

}
