import axios from "axios"
import { getToken } from "./auth"


// Address of the NestJS backend
export const API_URL = "http://localhost:3000"


// Header that sends the login token to protected routes
export function authHeader(token: string = getToken()) {
    return {
        headers: {
            Authorization: "Bearer " + token
        }
    }
}


// Turns an axios error into a readable message from the backend
export function getErrorMessage(err: unknown): string {

    if (axios.isAxiosError(err)) {

        if (err.response) {
            const message = err.response.data?.message

            if (Array.isArray(message)) {
                return message.join(", ")
            }

            if (typeof message == "string") {
                return message
            }

            return "Request failed with status " + err.response.status
        }

        return "Cannot reach the server. Is the backend running on " + API_URL + "?"
    }

    return "Something went wrong"
}


// True when the backend answered 404 (for example "No eKYC submission found")
export function isNotFound(err: unknown): boolean {
    return axios.isAxiosError(err) && err.response?.status == 404
}
