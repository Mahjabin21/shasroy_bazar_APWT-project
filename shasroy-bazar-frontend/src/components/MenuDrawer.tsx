"use client"

import Link from "next/link"
import Logo from "@/components/Logo"
import { MenuSection } from "@/lib/menu"
import Icon from "./Icon"
import LogoutButton from "./LogoutButton"
import MenuSections from "./MenuSections"


interface MenuDrawerProps {
    open: boolean,
    onClose: () => void,
    panel: string,
    homeHref: string,
    sections: MenuSection[],
    activeHref: string,
    children?: React.ReactNode,
}


// The menu that slides in from the left, the same for customers, merchants and admins
export default function MenuDrawer({ open, onClose, panel, homeHref, sections, activeHref, children }: MenuDrawerProps) {

    return (
        <>
            <div className={(open) ? "fixed inset-0 z-40 bg-black/50 transition-opacity" : "fixed inset-0 z-40 bg-black/50 transition-opacity opacity-0 pointer-events-none"} onClick={onClose}></div>

            <aside aria-label="Menu" inert={!open}
                className={((open) ? "translate-x-0" : "-translate-x-full invisible") + " fixed inset-y-0 left-0 z-50 w-[340px] max-w-[calc(100vw-72px)] bg-surface flex flex-col transition-all duration-200"}>

                {/* round close button just outside the menu */}
                <button className="absolute top-4 -right-14 size-11 rounded-full bg-surface text-ink shadow-md flex items-center justify-center hover:bg-mint cursor-pointer" aria-label="Close menu" onClick={onClose}>
                    <Icon name="close" />
                </button>

                <div className="px-7 pt-6 pb-4 text-center shrink-0">
                    <Link href={homeHref} onClick={onClose} className="inline-block">
                        <Logo width={200} height={60} className="h-15 w-auto mx-auto" />
                    </Link>
                    <p className="mt-1 text-xs font-semibold uppercase tracking-[0.2em] text-gold-text">{panel}</p>
                </div>

                <div className="mx-7 border-b border-line shrink-0">
                    <p className="w-1/2 py-3 text-center text-[15px] font-semibold uppercase tracking-wide border-b-2 border-ink -mb-px">Menu</p>
                </div>

                <div className="flex-1 overflow-y-auto px-7 py-2">
                    <MenuSections sections={sections} activeHref={activeHref} onPick={onClose} />
                    {children}
                    <div className="py-4"><LogoutButton /></div>
                </div>
            </aside>
        </>
    )

}
