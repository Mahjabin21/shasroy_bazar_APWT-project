"use client"

import { useEffect, useState } from "react"
import axios from "axios"
import Link from "next/link"
import Logo from "@/components/Logo"
import { usePathname } from "next/navigation"
import { API_URL, authHeader } from "@/lib/api"
import { adminMenu, adminSections, MenuItem, MenuSection, merchantMenu, merchantSections, pageName } from "@/lib/menu"
import Icon from "./Icon"
import MenuDrawer from "./MenuDrawer"
import PageTitle from "./PageTitle"
import SwitchAccount from "./SwitchAccount"
import ThemeButton from "./ThemeButton"
import Initials from "./Initials"


interface ShellFrameProps {
    role: string,
    name: string,
    children: React.ReactNode,
}


export default function ShellFrame({ role, name, children }: ShellFrameProps) {

    const pathname = usePathname()

    let [menuOpen, setMenuOpen] = useState<boolean>(false)
    let [unread, setUnread] = useState<number>(0)
    let [zoneName, setZoneName] = useState<string>("")

    // refreshed on every page change, and when a notification is read
    useEffect(() => {
        async function loadUnread() {
            try {
                const res = await axios.get<{ unreadCount: number }>(API_URL + "/notification/unread-count", authHeader())
                setUnread(res.data.unreadCount)
            }
            catch {
                setUnread(0)
            }
        }

        async function loadZones() {
            if (role != "merchant") {
                setZoneName("All zones")
                return
            }

            try {
                const zones = await axios.get<{ zones: { zoneName: string }[] }>(API_URL + "/merchants/zones", authHeader())
                setZoneName(zones.data.zones.map((z) => z.zoneName).join(", "))
            }
            catch {
                // the old zone names stay
            }
        }

        // both requests start together
        function loadData() {
            loadUnread()
            loadZones()
        }

        loadData()

        window.addEventListener("notifications-updated", loadData)
        return () => window.removeEventListener("notifications-updated", loadData)
    }, [role, pathname])

    // the Escape key closes the menu
    useEffect(() => {
        function onKey(e: KeyboardEvent) {
            if (e.key == "Escape") {
                setMenuOpen(false)
            }
        }

        window.addEventListener("keydown", onKey)
        return () => window.removeEventListener("keydown", onKey)
    }, [])

    let menu: MenuItem[] = merchantMenu
    let sections: MenuSection[] = merchantSections
    let panel: string = "Merchant panel"
    let badge: string = "Verified merchant"
    let home: string = "/merchant"
    let footer = [
        { title: "My store", links: [{ href: "/merchant/products", label: "Products" }, { href: "/merchant/inventory", label: "Inventory" }, { href: "/merchant/orders", label: "Orders" }] },
        { title: "Help", links: [{ href: "/merchant/profile", label: "Business profile" }, { href: "/notifications", label: "Notifications" }, { href: "/complaints", label: "Contact support" }] },
    ]

    if (role == "admin") {
        menu = adminMenu
        sections = adminSections
        panel = "Admin panel"
        badge = "Administrator"
        home = "/admin"
        footer = [
            { title: "Review", links: [{ href: "/admin/merchants", label: "Merchants" }, { href: "/admin/ekyc", label: "eKYC review" }, { href: "/admin/products", label: "Product moderation" }] },
            { title: "Platform", links: [{ href: "/admin/reports", label: "Reports" }, { href: "/admin/orders", label: "Orders" }, { href: "/admin/complaints", label: "Complaints" }] },
        ]
    }

    // the current page: exact match first, then the longest matching parent
    const current = menu.find((m) => m.href == pathname)
        ?? [...menu].sort((a, b) => b.href.length - a.href.length).find((m) => pathname.startsWith(m.href + "/"))

    // the dashboard has its own welcome heading, so the title is shown on the other pages only
    const showTitle = (current != undefined) && (current.href != home)

    return (
        <div className="min-h-[calc(100vh/var(--zoom,1))] flex flex-col">
            <PageTitle name={pageName(current, pathname)} />

            {/* side menu, hidden until it is opened */}
            <MenuDrawer open={menuOpen} onClose={() => setMenuOpen(false)} panel={panel} homeHref={home} sections={sections} activeHref={current?.href ?? ""}>
                    {
                        (role == "admin") ? (<></>) : (<>
                            <SwitchAccount href="/login?as=user" title="Switch to customer account" text="Shop with your customer number" onClick={() => setMenuOpen(false)} />
                            <div className="rounded-xl bg-gold-tint border border-gold-line p-4 mt-4">
                                <p className="font-semibold">Need help?</p>
                                <p className="text-sm text-muted my-1">Raise a complaint or contact support.</p>
                                <Link href="/complaints" onClick={() => setMenuOpen(false)} className="text-sm font-semibold text-gold-text hover:underline">Open support →</Link>
                            </div>
                        </>)
                    }
            </MenuDrawer>

            <header className="sticky top-0 z-30 bg-header border-b border-line">
                <div className="max-w-[1840px] mx-auto px-4 lg:px-10">

                    {/* menu and zone on the left, logo in the middle, account on the right */}
                    <div className="h-18 lg:h-22 grid grid-cols-[1fr_auto_1fr] items-center gap-2">
                        <div className="flex items-center gap-4 min-w-0">
                            <button className="flex items-center gap-2 h-11 px-2 -ml-2 rounded-lg font-semibold hover:bg-mint-soft cursor-pointer" aria-label="Open menu" aria-expanded={menuOpen} onClick={() => setMenuOpen(true)}>
                                <Icon name="menu" size={24} />
                                <span className="hidden sm:inline">Menu</span>
                            </button>
                            {
                                (zoneName) ? (
                                    <Link href={(role == "admin") ? "/admin/zones" : "/merchant/profile"} className="hidden md:flex items-center gap-2 leading-tight min-w-0 hover:text-primary">
                                        <span className="text-primary"><Icon name="pin" /></span>
                                        <span className="min-w-0">
                                            <span className="block text-xs text-muted">{(role == "admin") ? "Showing" : "Service zone"}</span>
                                            <span className="block text-sm font-semibold truncate">{zoneName}</span>
                                        </span>
                                    </Link>
                                ) : (<></>)
                            }
                        </div>

                        <Link href={home} aria-label="Shasroy Bazar dashboard">
                            <Logo width={220} height={66} className="h-10 sm:h-13 lg:h-16 w-auto" important />
                        </Link>

                        <div className="flex items-center justify-end gap-1 sm:gap-2">
                            <ThemeButton />
                           <Link href="/notifications" aria-label={unread + " unread notifications"} title="Notifications" className="relative size-11 max-sm:shrink-0 max-sm:flex-col-reverse max-sm:gap-0.5 rounded-lg flex items-center justify-center hover:bg-mint-soft">
    <Icon name="bell" size={23} />
    {(unread > 0) ? (<span className="absolute top-0.5 right-0.5 min-w-5 h-5 max-sm:static max-sm:h-4 px-1 rounded-full bg-gold text-on-gold text-xs font-bold flex items-center justify-center">{unread}</span>) : (<></>)}
</Link>
                            <Link href={(role == "admin") ? "/admin" : "/merchant/profile"} className="flex items-center gap-2 h-11 px-1 sm:px-2 rounded-lg hover:bg-mint-soft">
                                <Initials name={name} round />
                                <span className="hidden lg:block leading-tight text-left">
                                    <span className="block text-sm font-semibold max-w-44 truncate">{name}</span>
                                    <span className="text-xs text-primary flex items-center gap-1"><Icon name="check" size={13} />{badge}</span>
                                </span>
                            </Link>
                        </div>
                    </div>
                </div>
            </header>

            <main className="flex-1 w-full max-w-[1840px] mx-auto px-4 lg:px-10 pt-6 pb-10">
                {
                    (showTitle) ? (
                        <div className="mb-5">
                            <p className="text-sm text-muted mb-2"><Link href={home} className="hover:text-primary">Dashboard</Link> <span className="mx-1">›</span> {current?.title}</p>
                            <h1 className="text-4xl font-bold leading-tight">{current?.title}</h1>
                            <p className="text-muted">{current?.subtitle}</p>
                        </div>
                    ) : (<></>)
                }
                {children}
            </main>

            <footer className="bg-band text-white">
                <div className="max-w-[1840px] mx-auto px-4 lg:px-10 py-8 grid grid-cols-1 sm:grid-cols-3 gap-6">
                    <div>
                        <p className="font-serif text-2xl font-bold mb-1">Shasroy Bazar</p>
                        <p className="opacity-85">{(role == "admin") ? "Admin panel for a safe, fair and waste-free marketplace." : "Sell near-expiry stock before it goes to waste."}</p>
                    </div>
                    {
                        footer.map((col) => (
                            <div key={col.title} className="flex flex-col items-start gap-1.5">
                                <p className="font-bold">{col.title}</p>
                                {
                                    col.links.map((l) => (
                                        <Link key={l.href} href={l.href} className="opacity-85 hover:underline">{l.label}</Link>
                                    ))
                                }
                            </div>
                        ))
                    }
                </div>
            </footer>
        </div>
    )

}
