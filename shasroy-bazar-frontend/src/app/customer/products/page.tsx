"use client"

import { useEffect, useState } from "react"
import axios from "axios"
import Link from "next/link"
import { useSearchParams } from "next/navigation"
import { API_URL, authHeader, getErrorMessage } from "@/lib/api"
import { Product, ProductSearchResult } from "@/lib/types"
import ProductCard from "@/components/ProductCard"
import Message from "@/components/Message"

export type Filters = {
    q: string,
    category: string,
    minPrice: string,
    maxPrice: string,
    expiryBefore: string,
    sortBy: string,
    sortOrder: string,
}

const emptyFilters: Filters = {
    q: "",
    category: "",
    minPrice: "",
    maxPrice: "",
    expiryBefore: "",
    sortBy: "createdAt",
    sortOrder: "DESC",
}


// The search box in the top bar and the category tiles open this page with ?q= or ?category=
export default function ProductsPage() {

    const params = useSearchParams()

    // a new key starts the list again when the address changes
    return (
        <ProductList key={params.toString()} q={params.get("q") ?? ""} category={params.get("category") ?? ""} />
    )
}


function ProductList({ q, category }: { q: string, category: string }) {

    let [filters, setFilters] = useState<Filters>({ ...emptyFilters, q: q, category: category })
    let [search, setSearch] = useState<Filters>({ ...emptyFilters, q: q, category: category })
    let [page, setPage] = useState<number>(1)

    let [products, setProducts] = useState<Product[]>([])
    let [total, setTotal] = useState<number>(0)
    let [totalPages, setTotalPages] = useState<number>(0)
    let [loading, setLoading] = useState<boolean>(true)
    let [error, setError] = useState<string>("")

    useEffect(() => {
        async function loadData() {
            try {
                // only send the filters that were filled in
                const params: Record<string, string> = { page: String(page), limit: "12", sortBy: search.sortBy, sortOrder: search.sortOrder }

                if (search.q.trim()) params.q = search.q.trim()
                if (search.category.trim()) params.category = search.category.trim()
                if (search.minPrice) params.minPrice = search.minPrice
                if (search.maxPrice) params.maxPrice = search.maxPrice
                if (search.expiryBefore) params.expiryBefore = search.expiryBefore

                const res = await axios.get<ProductSearchResult>(API_URL + "/products", { ...authHeader(), params: params })

                setProducts(res.data.items)
                setTotal(res.data.pagination.total)
                setTotalPages(res.data.pagination.totalPages)
                setError("")
            }
            catch (err) {
                setProducts([])
                setTotal(0)
                setTotalPages(0)
                setError(getErrorMessage(err))
            }
            finally {
                setLoading(false)
            }
        }

        loadData()
    }, [search, page])


    return (
        <div>

            <form className="grid grid-cols-1 md:grid-cols-4 gap-3 card p-5 mb-6" onSubmit={(e) => {
                e.preventDefault()
                setPage(1)
                setSearch({ ...filters })
            }}>
                <input className="input md:col-span-2" type="text" placeholder="Search by name, e.g. milk" value={filters.q} onChange={(e) => {
                    setFilters({ ...filters, q: e.target.value })
                }}></input>

                <input className="input" type="text" placeholder="Category, e.g. Dairy" value={filters.category} onChange={(e) => {
                    setFilters({ ...filters, category: e.target.value })
                }}></input>

                <input className="input" type="date" title="Expires before" value={filters.expiryBefore} onChange={(e) => {
                    setFilters({ ...filters, expiryBefore: e.target.value })
                }}></input>

                <input className="input" type="number" min="0" step="0.01" placeholder="Min price" value={filters.minPrice} onChange={(e) => {
                    setFilters({ ...filters, minPrice: e.target.value })
                }}></input>

                <input className="input" type="number" min="0" step="0.01" placeholder="Max price" value={filters.maxPrice} onChange={(e) => {
                    setFilters({ ...filters, maxPrice: e.target.value })
                }}></input>

                <select className="input" value={filters.sortBy} onChange={(e) => {
                    setFilters({ ...filters, sortBy: e.target.value })
                }}>
                    <option value="createdAt">Newest</option>
                    <option value="price">Price</option>
                    <option value="expiryDate">Expiry date</option>
                    <option value="productName">Name</option>
                </select>

                <select className="input" value={filters.sortOrder} onChange={(e) => {
                    setFilters({ ...filters, sortOrder: e.target.value })
                }}>
                    <option value="DESC">High to low / newest first</option>
                    <option value="ASC">Low to high / oldest first</option>
                </select>

                <div className="md:col-span-4 flex gap-3">
                    <input className="btn btn-primary" type="submit" value="Search"></input>
                    <button type="button" className="btn btn-white" onClick={() => {
                        setFilters(emptyFilters)
                        setPage(1)
                        setSearch(emptyFilters)
                    }}>Clear</button>
                </div>
            </form>

            <Message error={error} />

            {
                (error.includes("zone")) ? (
                    <p className="mb-4"><Link href="/customer/zone" className="link">Select a service zone</Link> to see products.</p>
                ) : (<></>)
            }

            {
                (loading) ? (<p>Loading products...</p>) : (
                    <>
                        <p className="font-semibold mb-3">{total} products found</p>

                        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6 gap-4">
                            {
                                products.map((p) => (
                                    <ProductCard key={p.listingId} product={p} href={"/customer/products/" + p.listingId} />
                                ))
                            }
                        </div>

                        {
                            (totalPages > 1) ? (
                                <div className="flex items-center gap-3 mt-6">
                                    <button className="btn btn-white" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</button>
                                    <span>Page {page} of {totalPages}</span>
                                    <button className="btn btn-white" disabled={page >= totalPages} onClick={() => setPage(page + 1)}>Next</button>
                                </div>
                            ) : (<></>)
                        }
                    </>
                )
            }
        </div>
    )
}
