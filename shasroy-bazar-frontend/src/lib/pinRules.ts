// The same rules as the backend (src/common/pin-rules.ts), so the page can explain them before sending.
// The backend always checks again.

const common = ["159753", "357159", "147258", "258369", "147852", "123321", "321123", "456654", "654456", "789987"]

export const pinHint = "6 digits. Not 123456 or 111111, your mobile number or your date of birth."

export const easyPinMessage = "This PIN is too easy to guess. Do not use repeated digits, digits in order, your mobile number or your date of birth."


export function isEasyPin(pin: string, numbers: string[] = [], dateOfBirth: string = ""): boolean {

    const digits = pin.split("").map(Number)
    const steps = (by: number) => digits.every((d, i) => i == 0 || d == (digits[i - 1] + by + 10) % 10)

    const sameOrInOrder = steps(0) || steps(1) || steps(-1)
    const repeated = [2, 3].some((size) => pin == pin.slice(0, size).repeat(6 / size))
    const pairs = [0, 2, 4].every((i) => pin[i] == pin[i + 1])

    if (sameOrInOrder || repeated || pairs || common.includes(pin) || numbers.some((n) => n.includes(pin))) {
        return true
    }

    const [year, month, day] = dateOfBirth.split("-")
    if (!day) {
        return false
    }

    const yy = year.slice(2)
    return [day + month + yy, month + day + yy, yy + month + day, yy + day + month, year + month, month + year, day + year, year + day].includes(pin)
}


// The message under the PIN field, or undefined when the PIN is fine
export function checkNewPin(pin: string, numbers: string[] = [], dateOfBirth: string = ""): string | undefined {

    if (!/^\d{6}$/.test(pin)) {
        return "PIN must be 6 digits"
    }

    return (isEasyPin(pin, numbers, dateOfBirth)) ? easyPinMessage : undefined
}
