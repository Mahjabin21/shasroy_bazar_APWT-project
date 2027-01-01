import assert from "node:assert/strict"
import { POST } from "../src/app/api/expiry-photo/route.ts"
const send = (bytes, token="Bearer demo") => POST(new Request("http://localhost/api/expiry-photo", {
    method:"POST", headers:{ authorization:token, "content-type":"image/jpeg" }, body:new Uint8Array(bytes)
}))
Object.assign(process.env, { CLOUDINARY_CLOUD_NAME:"test", CLOUDINARY_API_KEY:"demo", CLOUDINARY_API_SECRET:"test-only" })
let allowed = false
let uploads = 0
global.fetch = async (url, options) => {
    if (url.endsWith("/merchants/profile")) return Response.json({merchant:allowed}, {status:allowed?200:403})
    uploads++
    assert.ok(options.body.get("signature"))
    return Response.json({secure_url:"https://res.cloudinary.com/test/image/upload/demo.jpg"})
}
const data = [255,216,255,1]
assert.equal((await send(data,"")).status,401)
assert.equal((await send(data)).status,403)
allowed=true
assert.equal((await send([1,2])).status,415)
assert.equal((await send(3145729)).status,413)
assert.equal((await send(data)).status,200)
assert.equal(uploads,1)
