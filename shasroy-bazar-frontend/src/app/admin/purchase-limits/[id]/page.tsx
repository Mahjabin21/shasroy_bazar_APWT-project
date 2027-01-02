import { Suspense } from "react"
import ListState from "@/components/ListState"
import LimitDetails from "./LimitDetails"


// useParams() reads the product number from the URL, so the client part is wrapped in Suspense
export default function ProductLimitPage() {
    return (
        <Suspense fallback={<ListState loading={true} count={0} emptyText="" />}>
            <LimitDetails />
        </Suspense>
    )
}
