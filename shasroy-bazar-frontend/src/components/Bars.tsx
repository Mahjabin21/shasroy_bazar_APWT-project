import Link from "next/link"


interface BarsProps {
    title: string,
    text?: string,
    bars: { label: string, value: number, note?: string, href?: string }[],
}


// Bars that lie down: name on the left, number on the right.
// With a link, the whole row opens that page.
export default function Bars({ title, text, bars }: BarsProps) {

    const max = Math.max(...bars.map((b) => b.value), 1)

    return (
        <section className="card p-6">
            <h3 className="card-title">{title}</h3>
            <p className="text-[13px] text-muted mb-4">{text}</p>

            <div className="flex flex-col gap-3.5">
                {
                    bars.map((b) => {
                        const row = (
                            <>
                                <span className="flex justify-between mb-1.5">
                                    <span>{b.label}</span>
                                    <span className="font-bold">{b.note ?? b.value}</span>
                                </span>
                                <span className="block h-3 rounded-r-[4px] bg-cream">
                                    <span className="block h-3 rounded-r-[4px] bg-primary" style={{ width: b.value / max * 100 + "%" }}></span>
                                </span>
                            </>
                        )

                        return (b.href) ? (
                            <Link key={b.label} href={b.href} className="block hover:text-primary">{row}</Link>
                        ) : (
                            <div key={b.label}>{row}</div>
                        )
                    })
                }
            </div>
        </section>
    )

}
