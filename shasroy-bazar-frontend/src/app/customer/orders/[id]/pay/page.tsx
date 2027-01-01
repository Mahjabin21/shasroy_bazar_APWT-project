import { Suspense } from "react"
import ListState from "@/components/ListState"
import PayOrder from "./PayOrder"


// useParams() and useSearchParams() read the address, so the client part is wrapped in Suspense
export default function PayPage() {
    return (
        <Suspense fallback={<ListState loading={true} count={0} emptyText="" />}>
            <PayOrder />
        </Suspense>
    )
}
