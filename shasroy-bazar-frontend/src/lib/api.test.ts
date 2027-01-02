import { AxiosError, AxiosHeaders, type AxiosResponse } from "axios"
import { describe, expect, it } from "vitest"
import { authHeader, getErrorMessage, isNotFound } from "./api"


// an error like axios makes it when the backend answers
function answer(status: number, data: unknown) {
    const config = { headers: new AxiosHeaders() }
    const response: AxiosResponse = { status, data, statusText: "", headers: {}, config }
    return new AxiosError("failed", undefined, config, undefined, response)
}


describe("getErrorMessage", () => {

    it("shows the message of the backend", () => {
        expect(getErrorMessage(answer(409, { message: "Zone name already exists" }))).toBe("Zone name already exists")
    })

    it("joins several messages of one form", () => {
        expect(getErrorMessage(answer(400, { message: ["Name is empty", "PIN must be 6 digits"] }))).toBe("Name is empty, PIN must be 6 digits")
    })

    it("still says something when the answer has no message", () => {
        expect(getErrorMessage(answer(500, "<html>"))).toBe("Request failed with status 500")
        expect(getErrorMessage(answer(502, undefined))).toBe("Request failed with status 502")
    })

    it("says that the backend cannot be reached", () => {
        expect(getErrorMessage(new AxiosError("Network Error"))).toMatch(/Cannot reach the server/)
    })

    it("never shows the text of a programming mistake", () => {
        expect(getErrorMessage(new TypeError("x is undefined"))).toBe("Something went wrong")
    })
})


describe("isNotFound", () => {

    it("is true only for 404", () => {
        expect(isNotFound(answer(404, {}))).toBe(true)
        expect(isNotFound(answer(403, {}))).toBe(false)
        expect(isNotFound(new AxiosError("Network Error"))).toBe(false)
    })
})


describe("authHeader", () => {

    it("sends the token as a Bearer token", () => {
        expect(authHeader("abc").headers.Authorization).toBe("Bearer abc")
    })
})
