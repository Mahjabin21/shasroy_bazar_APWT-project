import { Suspense } from "react"
import ListState from "@/components/ListState"
import OrderDetails from "./OrderDetails"


// useParams() reads the order id from the URL, so the client part is wrapped in Suspense
export default function OrderDetailsPage() {
    return (
        <Suspense fallback={<ListState loading={true} count={0} emptyText="" />}>
            <OrderDetails />
        </Suspense>
    )
}
