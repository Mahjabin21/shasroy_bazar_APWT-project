import { daysLeft } from "@/lib/dates"


export default function DaysLeft({ expiryDate }: { expiryDate: string }) {

    const left = daysLeft(expiryDate)

    let text: string = left + " days left"

    if (left < 0) {
        text = "Expired"
    }
    else if (left == 0) {
        text = "Today"
    }
    else if (left == 1) {
        text = "1 day left"
    }

    return (
        <span className={"inline-block whitespace-nowrap rounded-full text-xs font-semibold px-2.5 py-1 "
            + ((left <= 3) ? "bg-red-100 text-red-800" : (left <= 14) ? "bg-amber-100 text-amber-800" : "bg-mint text-primary")}>
            {text}
        </span>
    )

}
