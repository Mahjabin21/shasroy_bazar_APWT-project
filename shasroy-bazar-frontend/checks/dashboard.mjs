import assert from "node:assert/strict"
import { completedTotals, statusCounts, stockCounts } from "../src/lib/dashboardData.ts"
const order = { order_created_at: "2026-12-31T18:00:00Z", order_status: "Picked Up", total_amount: "13.45" }
const rows = [order, order, {...order, order_status:"Cancelled"}, {...order,order_created_at:"2026-12-31T17:59:59Z"}, {...order,order_created_at:"2026-01-01T01:00:00Z"}]
const now = new Date("2027-01-01T11:00:00Z")
assert.deepEqual(completedTotals(rows,now).map(d=>d.value), [0,0,0,0,13.45,26.9])
assert.deepEqual(statusCounts(rows).map(d=>d.value), [4,1])
assert.deepEqual(statusCounts([]), [])
assert.deepEqual(stockCounts([0,2,9.9,10,15].map((quantityAvailable,i)=>({quantityAvailable,listingStatus:i===4?"REMOVED":"ACTIVE"}))).map(d=>d.value),[1,2,1])
