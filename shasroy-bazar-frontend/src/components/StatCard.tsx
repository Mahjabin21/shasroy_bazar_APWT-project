
interface StatCardProps {
    label: string,
    value: string | number,
    color?: "white" | "gold" | "mint",
    note?: string,
}


export default function StatCard({ label, value, color, note }: StatCardProps) {

    let box: string = "bg-surface border-line"
    let labelColor: string = "text-muted"
    let valueColor: string = "text-ink"

    if (color == "gold") {
        box = "bg-gold-tint border-gold-line"
        labelColor = "text-gold-text"
    }
    else if (color == "mint") {
        box = "bg-mint-soft border-mint-line"
        labelColor = "text-primary"
        valueColor = "text-primary"
    }

    return (
        <div className={"rounded-2xl border px-6 py-5 " + box}>
            <p className={"text-sm " + labelColor}>{label}</p>
            <p className={"text-[28px] leading-tight font-bold mt-1 " + valueColor}>{value}</p>
            {(note) ? (<p className="text-[13px] text-muted mt-1">{note}</p>) : (<></>)}
        </div>
    )

}
