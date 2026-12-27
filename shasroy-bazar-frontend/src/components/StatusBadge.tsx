
interface StatusBadgeProps {
    status: string | null,
}

const greenWords = ["approved", "verified", "active", "success", "picked up", "delivered", "resolved", "completed", "paid", "refunded"]
const redWords = ["rejected", "failed", "cancelled", "suspended", "removed", "no show", "inactive", "deactivated", "expired", "blocked"]
const blueWords = ["confirmed", "preparing", "allocated", "assigned", "in_progress"]
const grayWords = ["closed", "simulated", "not submitted", "unknown"]


export default function StatusBadge({ status }: StatusBadgeProps) {

    let text: string = (status) ? status : "unknown"
    let lower: string = text.toLowerCase()

    // anything that is waiting (pending, submitted, ready...) is yellow
    let color: string = "bg-amber-100 text-amber-800"

    if (redWords.some((w) => lower.includes(w))) {
        color = "bg-red-100 text-red-800"
    }
    else if (grayWords.some((w) => lower.includes(w))) {
        color = "bg-gray-100 text-gray-600"
    }
    else if (greenWords.some((w) => lower.includes(w))) {
        color = "bg-mint text-primary"
    }
    else if (blueWords.some((w) => lower.includes(w))) {
        color = "bg-blue-100 text-blue-800"
    }

    // "PENDING" and "in_progress" are shown as "Pending" and "In progress"
    let label: string = text.replaceAll("_", " ")

    if (label == label.toUpperCase() || label == label.toLowerCase()) {
        label = label.charAt(0).toUpperCase() + label.slice(1).toLowerCase()
    }

    return (
        <span className={"inline-block whitespace-nowrap rounded-full text-xs font-semibold px-2.5 py-1 " + color}>
            {label}
        </span>
    )

}
