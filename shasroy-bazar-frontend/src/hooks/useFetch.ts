"use client"

import { useEffect, useState } from "react"
import axios from "axios"
import { API_URL, authHeader, getErrorMessage } from "@/lib/api"

type Result<T> = {
    path: string | null,
    key: string,
    data?: T,
    error: string,
}


// Loads data from the backend when the page opens.
// Example: const { data, loading, error, reload } = useFetch<Zone[]>("/service-zones")
//
// path   - the part after API_URL. Use null to load nothing yet.
// params - filled-in search values, for example { page: "1", q: "milk" }
export default function useFetch<T>(path: string | null, params?: Record<string, string>) {

    let [result, setResult] = useState<Result<T>>({ path: null, key: "", error: "" })
    let [count, setCount] = useState<number>(0)

    // the key changes when the address, the search values or the reload count changes
    const query = new URLSearchParams(params).toString()
    const address = (query) ? path + "?" + query : path
    const key = address + "#" + count

    useEffect(() => {
        if (address == null) {
            return
        }

        const controller = new AbortController()

        async function loadData() {
            try {
                const res = await axios.get<T>(API_URL + address, { ...authHeader(), signal: controller.signal })
                setResult({ path: path, key: key, data: res.data, error: "" })
            }
            catch (err) {
                // a stopped request is not an error
                if (!controller.signal.aborted) {
                    setResult((old) => ({ path: path, key: key, data: (old.path == path) ? old.data : undefined, error: getErrorMessage(err) }))
                }
            }
        }

        loadData()

        // the page was closed or a newer request started: stop the old one
        return () => controller.abort()
    }, [path, address, key])

    return {
        // old rows stay while the same list is loaded again, but never the data of another item
        data: (path != null && result.path == path) ? result.data : undefined,
        loading: path != null && result.key != key,
        error: (result.key == key) ? result.error : "",
        reload: () => setCount((old) => old + 1),
    }
}
