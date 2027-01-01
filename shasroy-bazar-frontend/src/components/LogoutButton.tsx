"use client"

import axios from "axios"
import { API_URL, authHeader } from "@/lib/api"
import { clearLogin, openAfterLoginChange } from "@/lib/auth"
import Icon from "./Icon"


export default function LogoutButton() {

    async function logout() {

        try {
            // FR-05: the backend blocks this token from being used again
            await axios.post(API_URL + "/auth/logout", {}, authHeader())
        }
        catch {
            // even if the request fails, remove the login from this browser
        }

        clearLogin()
        openAfterLoginChange("/login")
    }

    return (
        <button className="flex items-center gap-3 min-h-11 px-4 w-full rounded-[10px] text-base font-medium text-ink hover:bg-mint-soft cursor-pointer" onClick={logout}>
            <span className="text-primary"><Icon name="logout" /></span>
            Log out
        </button>
    )

}
