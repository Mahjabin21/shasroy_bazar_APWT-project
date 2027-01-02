import Logo from "@/components/Logo"
import Link from "next/link"
import ThemeButton from "./ThemeButton"


// White strip with the big logo, on the login, register and home pages
export default function LogoHeader() {

    return (
        <header className="relative bg-header border-b border-line h-20 md:h-30 flex items-center justify-center">
            <span className="absolute right-4 md:right-10"><ThemeButton /></span>
            <Link href="/">
                <Logo width={360} height={108} className="h-16 md:h-[106px] w-auto" important />
            </Link>
        </header>
    )

}
