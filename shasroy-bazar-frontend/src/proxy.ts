import { NextResponse } from "next/server"
import type { NextRequest } from "next/server"


// Runs before every protected page and sends people to /login
// when they are not logged in with the right role.
export function proxy(request: NextRequest) {

    const role = request.cookies.get("role")?.value ?? ""
    const path = request.nextUrl.pathname

    let allowed: boolean = true

    if (path.startsWith("/customer")) {
        allowed = (role == "user")
    }
    else if (path.startsWith("/merchant")) {
        allowed = (role == "merchant")
    }
    else if (path.startsWith("/admin")) {
        allowed = (role == "admin")
    }
    else if (path.startsWith("/complaints")) {
        allowed = (role == "user" || role == "merchant")
    }
    else if (path.startsWith("/notifications")) {
        allowed = (role != "")
    }

    if (allowed == false) {
        return NextResponse.redirect(new URL("/login", request.url))
    }

    return NextResponse.next()
}

export const config = {
    matcher: ["/customer/:path*", "/merchant/:path*", "/admin/:path*", "/complaints/:path*", "/notifications/:path*"],
}
