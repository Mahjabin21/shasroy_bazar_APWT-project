import Image from "next/image"
import Icon, { IconName } from "./Icon"


interface HeroProps {
    title: string,
    text: string,
    children: React.ReactNode,
}

const promises: { icon: IconName, title: string, text: string }[] = [
    { icon: "shield", title: "Verified stores", text: "Checked by us" },
    { icon: "tag", title: "Fair prices", text: "Set by the platform" },
    { icon: "clock", title: "Clear dates", text: "Expiry always shown" },
    { icon: "pin", title: "Easy pickup", text: "In your own zone" },
]


// Big banner at the top of the home pages
export default function Hero({ title, text, children }: HeroProps) {

    return (
        <section className="relative overflow-hidden rounded-2xl bg-hero mb-5">
            {/* photo on the right, behind the curved text area. Only the photo that is visible on this screen is downloaded */}
            <div className="absolute inset-y-0 right-0 hidden lg:block w-[56%]" aria-hidden="true">
                <Image src="/photos/hero.webp" alt="" fill sizes="(min-width: 1024px) 56vw, 100vw" className="photo object-cover" fetchPriority="high" />
            </div>
            <span className="absolute inset-y-0 left-0 w-full lg:w-[52%] bg-header lg:rounded-r-[120px]"></span>

            {/* on phones and tablets the photo sits on top */}
            <div className="relative h-48 sm:h-64 lg:hidden" aria-hidden="true">
                <Image src="/photos/hero.webp" alt="" fill sizes="100vw" className="photo object-cover" fetchPriority="high" />
            </div>

            <div className="relative grid grid-cols-1 lg:grid-cols-[52%_48%] lg:min-h-[440px]">
                <div className="p-6 sm:p-10 lg:py-12">
                    <h2 className="flex items-end text-[34px] sm:text-5xl xl:text-[56px] font-bold leading-[1.08] max-w-[560px]">{title}</h2>
                    <p className="text-base sm:text-lg text-ink/80 max-w-[430px] mt-4 mb-6">{text}</p>
                    <div className="flex flex-wrap gap-3">{children}</div>

                    <div className="grid grid-cols-2 xl:grid-cols-4 gap-x-4 gap-y-3 rounded-xl bg-surface p-4 mt-8 lg:mt-10 max-w-[640px]">
                        {
                            promises.map((p) => (
                                <div key={p.title} className="flex items-center gap-2.5">
                                    <span className="text-primary"><Icon name={p.icon} size={24} /></span>
                                    <span className="leading-tight">
                                        <span className="block text-sm font-bold">{p.title}</span>
                                        <span className="block text-xs text-muted">{p.text}</span>
                                    </span>
                                </div>
                            ))
                        }
                    </div>
                </div>

            </div>
        </section>
    )

}
