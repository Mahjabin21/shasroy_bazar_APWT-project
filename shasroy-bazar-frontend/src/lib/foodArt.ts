// Real photos in public/photos (Unsplash, free licence - see public/photos/LICENSE.txt).
// Used when a product has no photo of its own.
const words: [string, string][] = [
    // word in the product name -> photo
    ["orange juice", "orange-juice"], ["juice", "orange-juice"], ["drink", "beverages"], ["milkshake", "beverages"], ["soda", "beverages"],
    ["milk", "milk"], ["yogurt", "dairy"], ["cheese", "cheese"], ["butter", "cheese"], ["ghee", "dairy"],
    ["croissant", "croissant"], ["cake", "croissant"], ["pastry", "croissant"], ["bread", "bread"], ["bun", "bread"], ["toast", "bread"], ["baguette", "bread"],
    ["cookie", "snacks"], ["biscuit", "snacks"], ["chocolate", "snacks"], ["chips", "snacks"], ["snack", "snacks"], ["popcorn", "snacks"],
    ["rice", "grains"], ["flour", "grains"], ["lentil", "grains"], ["dal", "grains"], ["honey", "honey"], ["jam", "honey"],
    ["apple", "apple"], ["orange", "fruit"], ["banana", "fruit"], ["mango", "fruit"], ["grape", "fruit"], ["pineapple", "fruit"], ["fruit", "fruit"],
    ["broccoli", "broccoli"], ["tomato", "vegetables"], ["potato", "vegetables"], ["onion", "vegetables"], ["carrot", "vegetables"], ["vegetable", "vegetables"],
    ["chicken", "meat"], ["beef", "meat"], ["mutton", "meat"], ["meat", "meat"],
    ["fish", "fish"], ["hilsa", "fish"], ["shrimp", "fish"], ["prawn", "fish"],
]

const categories: [string, string, string][] = [
    // word in the category -> photo, short text
    ["dairy", "dairy", "Milk, cheese & more"],
    ["bakery", "bakery", "Breads, cakes & more"],
    ["fruit", "fruit", "Fresh & seasonal"],
    ["vegetable", "vegetables", "Fresh greens"],
    ["produce", "vegetables", "Fruits & vegetables"],
    ["meat", "meat", "Meat & poultry"],
    ["fish", "fish", "Fish & seafood"],
    ["beverage", "beverages", "Drinks & juices"],
    ["drink", "beverages", "Drinks & juices"],
    ["snack", "snacks", "Sweet & salty"],
    ["grain", "grains", "Rice & staples"],
    ["grocery", "all-products", "Everyday needs"],
]


export function categoryArt(category: string): { image: string, text: string } {

    const found = categories.find((c) => category.toLowerCase().includes(c[0]))

    if (found) {
        return { image: "/photos/" + found[1] + ".webp", text: found[2] }
    }

    return { image: "/photos/all-products.webp", text: "See products" }
}

export function productArt(name: string, category: string = ""): string {

    // \b = start of a word, so "tea" does not match "steak"
    const found = words.find((w) => new RegExp("\\b" + w[0]).test(name.toLowerCase()))

    return (found) ? "/photos/" + found[1] + ".webp" : categoryArt(category).image
}
