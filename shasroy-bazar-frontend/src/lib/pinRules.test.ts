import { describe, expect, it } from "vitest"
import { checkNewPin, easyPinMessage } from "./pinRules"


describe("checkNewPin", () => {

    it("accepts a good PIN", () => {
        expect(checkNewPin("739164", ["01711111111"], "1998-05-10")).toBeUndefined()
    })

    it.each(["", "1234", "12345", "1234567", "12a456", "12 456"])("refuses \"%s\", because it is not 6 digits", (pin) => {
        expect(checkNewPin(pin)).toBe("PIN must be 6 digits")
    })

    it.each(["111111", "123456", "654321", "890123", "121212", "123123", "112233", "147258"])("refuses the easy PIN %s", (pin) => {
        expect(checkNewPin(pin)).toBe(easyPinMessage)
    })

    it("refuses a part of the person's own mobile number", () => {
        expect(checkNewPin("739164", ["01739164555"])).toBe(easyPinMessage)
    })

    it.each(["100598", "980510", "199805", "101998"])("refuses the date of birth as %s", (pin) => {
        expect(checkNewPin(pin, [], "1998-05-10")).toBe(easyPinMessage)
    })
})
