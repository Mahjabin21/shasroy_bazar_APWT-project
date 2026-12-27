
interface OrderStepsProps {
    status: string,
}

const steps = ["Placed", "Confirmed", "Ready", "Picked up"]


// "1 Placed - 2 Confirmed - 3 Ready - 4 Picked up"
export default function OrderSteps({ status }: OrderStepsProps) {

    let done: number = 1

    if (status == "Confirmed" || status == "Preparing") {
        done = 2
    }
    else if (status == "Ready for Pickup") {
        done = 3
    }
    else if (status == "Picked Up") {
        done = 4
    }

    return (
        <div className="flex justify-between">
            {
                steps.map((s, index) => (
                    <div key={s} className="flex flex-col items-center gap-1.5">
                        <span className={(index < done)
                            ? "size-7 rounded-full bg-primary text-white text-xs font-semibold flex items-center justify-center"
                            : "size-7 rounded-full border-2 border-line text-muted text-xs font-semibold flex items-center justify-center"}>
                            {index + 1}
                        </span>
                        <span className={(index == done - 1) ? "text-xs font-semibold text-primary" : "text-xs text-muted"}>{s}</span>
                    </div>
                ))
            }
        </div>
    )

}
