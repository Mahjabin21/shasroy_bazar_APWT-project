import Image from "next/image"


interface LogoProps {
    width: number,
    height: number,
    className?: string,
    important?: boolean,    // true for the logo at the top of the page
}


// The logo, with a lighter version for the dark theme.
// The hidden one is never downloaded, because images are lazy by default.
export default function Logo({ width, height, className, important }: LogoProps) {

    return (
        <>
            <span className="contents dark:hidden">
                <Image src="/logo.png" alt="Shasroy Bazar" width={width} height={height} className={className} fetchPriority={(important) ? "high" : "auto"} />
            </span>
            <span className="hidden dark:contents">
                <Image src="/logo-dark.png" alt="Shasroy Bazar" width={width} height={height} className={className} fetchPriority={(important) ? "high" : "auto"} />
            </span>
        </>
    )

}
