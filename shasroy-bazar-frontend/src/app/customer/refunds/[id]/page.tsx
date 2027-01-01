import { Suspense } from "react"
import ListState from "@/components/ListState"
import RefundDetails from "./RefundDetails"


// useParams() reads the refund id from the URL, so the client part is wrapped in Suspense
export default function RefundDetailsPage() {
    return (
        <Suspense fallback={<ListState loading={true} count={0} emptyText="" />}>
            <RefundDetails />
        </Suspense>
    )
}
