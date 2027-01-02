import Image from "next/image"
import Logo from "@/components/Logo"

// Green panel on the left of the customer login and sign up pages
export default function BrandPanel() {

    return (
        <aside className="hidden lg:flex flex-col rounded-2xl bg-band text-white px-11 py-10">
            <div className="self-start rounded-xl bg-surface px-4 py-2.5">
                <Logo width={250} height={75} className="w-[230px] h-auto" important />
            </div>

            <p className="mt-10 font-serif text-5xl font-bold leading-[1.1]">Shop smart.</p>
            <p className="font-serif text-5xl font-bold leading-[1.1] text-sun">Live better.</p>
            <p className="mt-4 text-lg text-white/85">Safe food from verified stores,<br />at better prices in your own zone.</p>

            <div className="relative flex-1 min-h-60 mt-8 rounded-xl overflow-hidden" aria-hidden="true">
                <Image src="/photos/login.webp" alt="" fill sizes="(min-width: 1024px) 40vw, 1px" className="photo object-cover" />
            </div>
        </aside>
    )

}
