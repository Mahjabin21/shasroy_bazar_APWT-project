import { Suspense } from "react"
import OrderDetails from "./OrderDetails"


// useParams() reads the order id from the URL, so the client part is wrapped in Suspense
export default function OrderDetailsPage() {
    return (
        <Suspense fallback={<p>Loading order...</p>}>
            <OrderDetails />
        </Suspense>
    )
}
