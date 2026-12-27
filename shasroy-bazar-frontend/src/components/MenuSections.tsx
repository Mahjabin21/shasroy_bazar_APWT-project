"use client"

import { useState } from "react"
import Link from "next/link"
import { MenuSection } from "@/lib/menu"
import Icon from "./Icon"


interface MenuSectionsProps {
    sections: MenuSection[],
    activeHref: string,
    onPick: () => void,
}


// The side menu, like a shop website: a group with one page is a plain link (HOME),
// a group with more pages has an arrow and shows its pages only when it is clicked.
export default function MenuSections({ sections, activeHref, onPick }: MenuSectionsProps) {

    let [openSection, setOpenSection] = useState<string>("")

    return (
        <nav aria-label="Main menu">
            {
                sections.map((s) => {
                    const isOpen = (openSection == s.title)
                    const hasActive = s.items.some((m) => m.href == activeHref)
                    const listId = "menu-" + s.title.replaceAll(" ", "-").toLowerCase()

                    if (s.items.length == 1) {
                        return (
                            <Link key={s.title} href={s.items[0].href} onClick={onPick}
                                className={((hasActive) ? "text-primary font-semibold" : "hover:text-primary") + " flex items-center h-14 text-[17px] uppercase tracking-wide"}>
                                {s.title}
                            </Link>
                        )
                    }

                    return (
                        <div key={s.title}>
                            <button className={((hasActive) ? "text-primary font-semibold" : "hover:text-primary") + " w-full flex items-center justify-between h-14 text-left text-[17px] uppercase tracking-wide cursor-pointer"}
                                aria-expanded={isOpen} aria-controls={listId}
                                onClick={() => setOpenSection((isOpen) ? "" : s.title)}>
                                {s.title}
                                <span className={(isOpen) ? "rotate-180 transition-transform" : "transition-transform"}>
                                    <Icon name="chevron" size={20} />
                                </span>
                            </button>

                            {
                                (isOpen) ? (
                                    <div id={listId} className="mb-2 border-l-2 border-mint-line">
                                        {
                                            s.items.map((m) => (
                                                <Link key={m.href} href={m.href} onClick={onPick}
                                                    className={(m.href == activeHref)
                                                        ? "flex items-center gap-3 h-11 pl-4 bg-mint text-primary font-semibold rounded-r-lg"
                                                        : "flex items-center gap-3 h-11 pl-4 text-muted hover:text-primary hover:bg-mint-soft rounded-r-lg"}>
                                                    <Icon name={m.icon} size={18} />
                                                    {m.label}
                                                </Link>
                                            ))
                                        }
                                    </div>
                                ) : (<></>)
                            }
                        </div>
                    )
                })
            }
        </nav>
    )

}
