
const steps = ["Cart", "Checkout", "Payment", "Done"]


// "1 Cart - 2 Checkout - 3 Payment - 4 Done" at the top of the ordering pages
export default function CheckoutSteps({ current }: { current: number }) {

    return (
        <ol className="flex items-center justify-center gap-2 sm:gap-4 mb-7">
            {
                steps.map((s, index) => (
                    <li key={s} className="flex items-center gap-2 sm:gap-4">
                        <span className="flex flex-col sm:flex-row items-center gap-1.5 sm:gap-2.5">
                            <span className={(index <= current)
                                ? "size-8 rounded-full bg-primary text-white text-sm font-semibold flex items-center justify-center"
                                : "size-8 rounded-full bg-surface border border-line text-muted text-sm font-semibold flex items-center justify-center"}>
                                {(index < current) ? "✓" : index + 1}
                            </span>
                            <span className={(index == current) ? "text-[13px] font-semibold text-primary" : "text-[13px] text-muted"}>{s}</span>
                        </span>
                        {(index < steps.length - 1) ? (<span className={(index < current) ? "w-6 sm:w-16 h-0.5 bg-primary" : "w-6 sm:w-16 h-0.5 bg-line"}></span>) : (<></>)}
                    </li>
                ))
            }
        </ol>
    )

}
