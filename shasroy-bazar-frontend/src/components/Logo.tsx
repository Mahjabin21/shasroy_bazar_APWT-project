import Image from "next/image"


interface LogoProps {
    width: number,
    height: number,
    className?: string,
    priority?: boolean,
}


// The logo, with a lighter version for the dark theme
export default function Logo({ width, height, className, priority }: LogoProps) {

    return (
        <>
            <span className="contents dark:hidden">
                <Image src="/logo.png" alt="Shasroy Bazar" width={width} height={height} className={className} priority={priority} />
            </span>
            <span className="hidden dark:contents">
                <Image src="/logo-dark.png" alt="Shasroy Bazar" width={width} height={height} className={className} priority={priority} />
            </span>
        </>
    )

}
