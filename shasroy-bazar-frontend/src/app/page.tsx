import type { Metadata } from "next"
import Link from "next/link"
import Image from "next/image"
import LogoHeader from "@/components/LogoHeader"
import Hero from "@/components/Hero"

export const metadata: Metadata = {
    title: "Shasroy Bazar | Good food, kinder prices",
}


// Static page (no data), built once at build time
export default function HomePage() {

    const features: { image: string, title: string, text: string }[] = [
        { image: "bakery", title: "Discounted surplus food", text: "Buy near-expiry products from verified merchants at system-controlled prices." },
        { image: "zone-deals", title: "Zone-based service", text: "Choose your service zone and see only the products available near you." },
        { image: "donation", title: "Donations", text: "Donate eligible products so verified organisations can distribute them." },
        { image: "bundle", title: "Safe pickup", text: "Every paid order gets a 6-digit pickup code that the merchant checks at handover." },
    ]

    return (
        <div className="min-h-[calc(100vh/var(--zoom,1))]">
            <LogoHeader />

            <main className="max-w-[1840px] mx-auto px-4 lg:px-10 py-6">
                <Hero title="Good food, kinder prices." text="Verified stores in your zone sell safe products close to their best-before date. You save money and less food is wasted.">
                    <Link href="/register" className="btn btn-primary !min-h-12 !px-7">Create account →</Link>
                    <Link href="/login" className="btn btn-outline !min-h-12 !px-7">Log in</Link>
                </Hero>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-5">
                    {
                        features.map((f) => (
                            <div key={f.title} className="flex flex-col text-center rounded-xl bg-cream overflow-hidden">
                                <div className="relative h-40">
                                    <Image src={"/photos/" + f.image + ".webp"} alt="" fill sizes="(min-width: 1024px) 25vw, (min-width: 640px) 50vw, 100vw" className="photo photo object-cover" />
                                </div>
                                <div className="p-5">
                                    <h2 className="text-xl font-bold mb-1">{f.title}</h2>
                                    <p className="text-ink/80">{f.text}</p>
                                </div>
                            </div>
                        ))
                    }
                </div>

                <section className="relative overflow-hidden rounded-2xl bg-band text-white p-8 sm:pr-[40%]">
                    <h2 className="text-3xl font-bold uppercase !text-white">Sell on <span className="text-sun">Shasroy Bazar</span></h2>
                    <p className="text-lg text-white/90 max-w-[640px] mt-2">
                        Create a customer account first, then open Become a Merchant and send your business details.
                        After an administrator approves you, use Merchant login with the same mobile number and PIN.
                    </p>
                    <div className="hidden sm:block absolute inset-y-0 right-0 w-[36%]" aria-hidden="true">
                        <Image src="/photos/seller.webp" alt="" fill sizes="36vw" className="photo object-cover" />
                        <span className="absolute inset-y-0 left-0 w-24 bg-gradient-to-r from-band to-transparent"></span>
                    </div>
                </section>
            </main>
        </div>
    )
}
