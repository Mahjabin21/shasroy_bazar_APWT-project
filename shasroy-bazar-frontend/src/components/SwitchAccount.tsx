import Link from "next/link"
import Icon from "./Icon"


interface SwitchAccountProps {
    href: string,
    title: string,
    text: string,
    onClick?: () => void,
}


// Goes from the customer account to the store and back. The login page always asks for the PIN of the other account.
export default function SwitchAccount({ href, title, text, onClick }: SwitchAccountProps) {

    return (
        <Link href={href} onClick={onClick} className="flex items-center gap-3 rounded-xl bg-gold-tint border border-gold-line p-4 mt-4 hover:border-gold-text">
            <span className="text-gold-text"><Icon name="store" /></span>
            <span>
                <span className="block font-semibold">{title}</span>
                <span className="block text-[13px] text-muted">{text}</span>
            </span>
        </Link>
    )

}
