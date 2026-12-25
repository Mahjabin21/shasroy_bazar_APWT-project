import { Suspense } from "react"
import EditProduct from "./EditProduct"


// useParams() reads the product id from the URL, so the client part is wrapped in Suspense
export default function EditProductPage() {
    return (
        <Suspense fallback={<p>Loading product...</p>}>
            <EditProduct />
        </Suspense>
    )
}
