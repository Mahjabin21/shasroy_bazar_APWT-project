import { Suspense } from "react"
import PayOrder from "./PayOrder"


// useParams() and useSearchParams() read the address, so the client part is wrapped in Suspense
export default function PayPage() {
    return (
        <Suspense fallback={<p>Loading payment...</p>}>
            <PayOrder />
        </Suspense>
    )
}
