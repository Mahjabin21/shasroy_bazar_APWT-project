// Login information is kept in cookies so that both
// client pages (document.cookie) and server pages (cookies()) can read it.

export type Role = "user" | "merchant" | "admin"


function setCookie(name: string, value: string) {
    // 1 day, same as the backend token expiry
    document.cookie = name + "=" + encodeURIComponent(value) + "; path=/; max-age=86400"
}

function readCookie(name: string): string {

    if (typeof document == "undefined") {
        return ""
    }

    let parts = document.cookie.split("; ")

    for (let part of parts) {
        if (part.startsWith(name + "=")) {
            return decodeURIComponent(part.substring(name.length + 1))
        }
    }

    return ""
}


export function saveLogin(token: string, role: Role, name: string) {
    setCookie("token", token)
    setCookie("role", role)
    setCookie("name", name)
}

export function getToken(): string {
    return readCookie("token")
}

export function getRole(): string {
    return readCookie("role")
}

// The id inside the login token, or "" when nobody is logged in.
// Only for keeping things apart in this browser: the backend checks the token itself.
export function getLoginId(): string {
    try {
        const middle = getToken().split(".")[1].replaceAll("-", "+").replaceAll("_", "/")
        return String(JSON.parse(atob(middle)).sub)
    }
    catch {
        return ""
    }
}

// Next.js keeps the last pages in memory, with the data of the person who was logged in.
// Loading the whole site again empties that memory, so the next person never sees it.
export function openAfterLoginChange(path: string) {
    window.location.assign(path)
}

export function clearLogin() {
    document.cookie = "token=; path=/; max-age=0"
    document.cookie = "role=; path=/; max-age=0"
    document.cookie = "name=; path=/; max-age=0"
}
