import assert from "node:assert/strict"
import { stockPath, removalPath, itemPath, wholeQuantity } from "../src/lib/productActions.ts"
assert.equal(stockPath(42), "/inventory/42")
assert.equal(removalPath(42), "/expiry/removals/42")
assert.equal(itemPath(6,42), "/bundles/6/items/42")
for (const bad of ["", "0", "-1", "1.5", "100000000", "abc"]) assert.equal(wholeQuantity(bad), null)
assert.equal(wholeQuantity("2"), 2)
assert.equal(wholeQuantity("99999999"), 99999999)
