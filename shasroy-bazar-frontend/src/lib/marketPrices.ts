import axios from "axios"


// one price on the admin pricing page
export type MarketPrice = {
    referenceId: number,
    category: string,
    productName: string | null,
    unit: string,
    marketPrice: string,
    lowestPrice: string | null,
    highestPrice: string | null,
    sourceType: string,
    sourceName: string,
    priceDate: string,
    isOld: boolean,
    approvedBy: string | null,
}

// what the form starts with when the admin picks a product from a list
export type PickedProduct = {
    category: string,
    productName: string,
    unit: string,
    marketPrice: string,
}

// a change of more than 30%, sent back by the backend before it is saved
export type PriceChange = {
    line: number,
    category: string,
    productName: string | null,
    unit: string,
    lastPrice: number,
    newPrice: number,
    changePercent: number,
}


// The large changes that need a second confirmation, or an empty list when it is another error
export function changesToConfirm(err: unknown): PriceChange[] {
    if (axios.isAxiosError(err) && err.response?.status == 409 && err.response.data?.needsConfirmation) {
        return err.response.data.changes
    }

    return []
}


// "Prices saved. 2 waiting listings have a price now."
export function pricedText(count: number): string {
    if (count == 0) {
        return ""
    }

    return " " + count + ((count == 1) ? " waiting listing has" : " waiting listings have") + " a price now."
}
