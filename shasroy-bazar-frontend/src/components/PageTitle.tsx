// The text in the browser tab. React moves the <title> tag into the <head> by itself.
// Used for pages that are Client Components, because "metadata" works only in Server Components.
export default function PageTitle({ name }: { name: string }) {
    return <title>{name + " | Shasroy Bazar"}</title>
}
