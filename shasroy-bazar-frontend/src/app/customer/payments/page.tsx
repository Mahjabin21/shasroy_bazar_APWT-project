"use client"

import { useEffect, useState } from "react"
import axios from "axios"
import Link from "next/link"
import { API_URL, authHeader, getErrorMessage } from "@/lib/api"
import { Payment } from "@/lib/types"
import StatusBadge from "@/components/StatusBadge"
import Message from "@/components/Message"


export default function MyPaymentsPage() {

    let [payments, setPayments] = useState<Payment[]>([])
    let [loading, setLoading] = useState<boolean>(true)
    let [error, setError] = useState<string>("")

    useEffect(() => {
        async function loadData() {
            try {
                const res = await axios.get<{ payments: Payment[] }>(API_URL + "/payments/my-payments", authHeader())
                setPayments(res.data.payments)
            }
            catch (err) {
                setError(getErrorMessage(err))
            }
            finally {
                setLoading(false)
            }
        }

        loadData()
    }, [])


    return (
        <div>

            <Message error={error} />

            {
                (loading) ? (<p>Loading payments...</p>) : (payments.length == 0) ? (
                    <p className="text-muted">No payments yet.</p>
                ) : (
                    <div className="table-box">
                        <table className="table">
                            <thead>
                                <tr><th>Payment</th><th>Order</th><th>Amount</th><th>Method</th><th>Status</th><th>Transaction ref</th><th>Date</th></tr>
                            </thead>
                            <tbody>
                                {
                                    payments.map((p) => (
                                        <tr key={p.payment_id}>
                                            <td>#{p.payment_id}</td>
                                            <td><Link href={"/customer/orders/" + p.order_id} className="link">#{p.order_id}</Link></td>
                                            <td>৳{p.amount}</td>
                                            <td>{p.payment_method}</td>
                                            <td><StatusBadge status={p.payment_status} /></td>
                                            <td className="text-xs">{p.provider_txn_id}</td>
                                            <td>{new Date(p.initiated_at).toLocaleString()}</td>
                                        </tr>
                                    ))
                                }
                            </tbody>
                        </table>
                    </div>
                )
            }
        </div>
    )
}
