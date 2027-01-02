"use client"

import { useEffect, useState } from "react"
import axios from "axios"
import Link from "next/link"
import Logo from "@/components/Logo"
import { usePathname, useRouter } from "next/navigation"
import { API_URL, authHeader } from "@/lib/api"
import { getCart } from "@/lib/cart"
import { accountMenu, customerSections, pageName, userMenu } from "@/lib/menu"
import { MerchantApplication } from "@/lib/types"
import Icon from "./Icon"
import MenuDrawer from "./MenuDrawer"
import PageTitle from "./PageTitle"
import SwitchAccount from "./SwitchAccount"
import ThemeButton from "./ThemeButton"


// Customer pages look like a shop: the logo in the middle of the header,
// and a side menu that stays hidden until the menu button is clicked.
export default function CustomerFrame({ children }: { children: React.ReactNode }) {

    const pathname = usePathname()
    const router = useRouter()

    let [menuOpen, setMenuOpen] = useState<boolean>(false)
    let [search, setSearch] = useState<string>("")
    let [zoneName, setZoneName] = useState<string>("")
    let [unread, setUnread] = useState<number>(0)
    let [cartCount, setCartCount] = useState<number>(0)
    let [store, setStore] = useState<MerchantApplication | null>(null)

    // refreshed on every page change, and when a page changes the cart, the zone or the notifications
    useEffect(() => {
        async function loadZone() {
            try {
                const zone = await axios.get<{ selectedZone: { zoneName: string, zoneStatus: string } | null }>(API_URL + "/users/selected-zone", authHeader())
                const selected = zone.data.selectedZone
                setZoneName((!selected) ? "Choose a zone" : (selected.zoneStatus == "active") ? selected.zoneName : selected.zoneName + " (closed)")
            }
            catch {
                // the old zone name stays
            }
        }

        async function loadUnread() {
            try {
                const res = await axios.get<{ unreadCount: number }>(API_URL + "/notification/unread-count", authHeader())
                setUnread(res.data.unreadCount)
            }
            catch {
                setUnread(0)
            }
        }

        // both requests start together
        function loadData() {
            setCartCount(getCart().length)
            loadZone()
            loadUnread()
        }

        loadData()

        window.addEventListener("shop-updated", loadData)
        window.addEventListener("notifications-updated", loadData)
        return () => {
            window.removeEventListener("shop-updated", loadData)
            window.removeEventListener("notifications-updated", loadData)
        }
    }, [pathname])

    // the store link is only needed in the menu, so it is loaded when the menu opens
    useEffect(() => {
        async function loadStore() {
            try {
                const res = await axios.get<{ application: MerchantApplication | null }>(API_URL + "/merchants/application", authHeader())
                setStore(res.data.application)
            }
            catch {
                setStore(null)
            }
        }

        if (menuOpen) {
            loadStore()
        }
    }, [menuOpen])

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

    // every customer sees the merchant link; only an approved store goes on to the merchant login
    const canSwitch = (store?.status == "approved" && store.hasStoreLogin)

    let storeText: string = "Apply to open your own store"
    if (store?.status == "approved") {
        storeText = (canSwitch) ? store.businessName : "Choose your store number and PIN first"
    }
    else if (store?.status == "pending") {
        storeText = "Your store is waiting for admin approval"
    }
    else if (store) {
        storeText = "Your store is " + store.status + ". See why"
    }

    const menu = [...userMenu, ...accountMenu]
    const current = menu.find((m) => m.href == pathname)

    // /customer/products/5 keeps "Products" highlighted
    const active = current ?? menu.find((m) => m.href != "/customer" && pathname.startsWith(m.href + "/"))

    return (
        <div className="min-h-[calc(100vh/var(--zoom,1))] flex flex-col">
            <PageTitle name={pageName(active, pathname)} />

            {/* side menu, hidden until it is opened */}
            <MenuDrawer open={menuOpen} onClose={() => setMenuOpen(false)} panel="Customer" homeHref="/customer" sections={customerSections} activeHref={active?.href ?? ""}>
                <SwitchAccount href={(canSwitch) ? "/login?as=merchant" : "/customer/become-merchant"} title="Switch to merchant account" text={storeText} onClick={() => setMenuOpen(false)} />
            </MenuDrawer>

            <header className="sticky top-0 z-30 bg-header border-b border-line">
                <div className="max-w-[1840px] mx-auto px-4 lg:px-10">

                    {/* menu and zone on the left, logo in the middle, icons on the right */}
                    <div className="h-18 lg:h-22 grid grid-cols-[1fr_auto_1fr] items-center gap-2">
                        <div className="flex items-center gap-4">
                            <button className="flex items-center gap-2 h-11 px-2 -ml-2 rounded-lg font-semibold hover:bg-mint-soft cursor-pointer" aria-label="Open menu" aria-expanded={menuOpen} onClick={() => setMenuOpen(true)}>
                                <Icon name="menu" size={24} />
                                <span className="hidden sm:inline">Menu</span>
                            </button>
                            <Link href="/customer/zone" className="hidden md:flex items-center gap-2 leading-tight hover:text-primary">
                                <span className="text-primary"><Icon name="pin" /></span>
                                <span>
                                    <span className="block text-xs text-muted">Pickup zone</span>
                                    <span className="block text-sm font-semibold">{zoneName}</span>
                                </span>
                            </Link>
                        </div>

                        <Link href="/customer" aria-label="Shasroy Bazar home">
                            <Logo width={220} height={66} className="h-10 sm:h-13 lg:h-16 w-auto" important />
                        </Link>

                        <div className="flex items-center justify-end gap-1 sm:gap-2">
                            <ThemeButton />
                            <Link href="/notifications" aria-label={unread + " unread notifications"} title="Notifications" className="relative size-11 rounded-lg flex items-center justify-center hover:bg-mint-soft">
                                <Icon name="bell" size={23} />
                                {(unread > 0) ? (<span className="absolute top-0.5 right-0.5 min-w-5 h-5 px-1 rounded-full bg-gold text-on-gold text-xs font-bold flex items-center justify-center">{unread}</span>) : (<></>)}
                            </Link>
                            <Link href="/customer/orders" className="hidden md:flex items-center gap-2 h-11 px-3 rounded-lg text-sm font-semibold hover:bg-mint-soft">
                                <Icon name="orders" size={22} />
                                My Orders
                            </Link>
                            <Link href="/customer/cart" aria-label={"Cart, " + cartCount + " products"} className="relative flex items-center gap-2 h-11 px-2 sm:px-3 rounded-lg text-sm font-semibold hover:bg-mint-soft">
                                <span className="relative">
                                    <Icon name="cart" size={24} />
                                    {(cartCount > 0) ? (<span data-testid="cart-count" className="absolute -top-2 -right-2.5 min-w-4.5 h-4.5 px-1 rounded-full bg-primary text-white text-xs font-bold flex items-center justify-center">{cartCount}</span>) : (<></>)}
                                </span>
                                <span className="hidden sm:inline ml-1">Cart</span>
                            </Link>
                        </div>
                    </div>

                    {/* search, in the middle under the logo */}
                    <form role="search" className="relative max-w-[640px] mx-auto pb-3.5"
                        onSubmit={(e) => {
                            e.preventDefault()
                            router.push("/customer/products?q=" + encodeURIComponent(search.trim()))
                        }}>
                        <input className="w-full h-12 pl-5 pr-14 rounded-full border border-line bg-surface placeholder:text-muted focus:outline-2 focus:outline-primary" type="search" aria-label="Search products" placeholder="Search for milk, bread, rice..." value={search} onChange={(e) => setSearch(e.target.value)}></input>
                        <button className="absolute right-1 top-1 size-10 rounded-full bg-primary text-white flex items-center justify-center hover:bg-primary-dark cursor-pointer" aria-label="Search"><Icon name="search" /></button>
                    </form>
                </div>
            </header>

            <main className="flex-1 w-full max-w-[1840px] mx-auto px-4 lg:px-10 pt-6 pb-10">
                {
                    (current && pathname != "/customer") ? (
                        <div className="mb-5">
                            <p className="text-sm text-muted mb-2"><Link href="/customer" className="hover:text-primary">Home</Link> <span className="mx-1">›</span> {current.title}</p>
                            <h1 className="text-4xl font-bold leading-tight">{current.title}</h1>
                            <p className="text-muted">{current.subtitle}</p>
                        </div>
                    ) : (<></>)
                }
                {children}
            </main>

            <footer className="bg-band text-white">
                <div className="max-w-[1840px] mx-auto px-4 lg:px-10 py-8 grid grid-cols-1 sm:grid-cols-3 gap-6">
                    <div>
                        <p className="font-serif text-2xl font-bold mb-1">Shasroy Bazar</p>
                        <p className="opacity-85">Safe, near-expiry products from verified stores in your zone.</p>
                    </div>
                    <div className="flex flex-col items-start gap-1.5">
                        <p className="font-bold">Shop</p>
                        <Link href="/customer/products" className="opacity-85 hover:underline">All products</Link>
                        <Link href="/customer/bundles" className="opacity-85 hover:underline">Food bundles</Link>
                        <Link href="/customer/donations" className="opacity-85 hover:underline">Donate food</Link>
                    </div>
                    <div className="flex flex-col items-start gap-1.5">
                        <p className="font-bold">Help</p>
                        <Link href="/customer/orders" className="opacity-85 hover:underline">Track my orders</Link>
                        <Link href="/customer/refunds" className="opacity-85 hover:underline">Refunds</Link>
                        <Link href="/complaints" className="opacity-85 hover:underline">Contact support</Link>
                    </div>
                </div>
            </footer>
        </div>
    )

}
