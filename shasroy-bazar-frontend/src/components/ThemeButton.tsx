"use client"

import Icon from "./Icon"


// Switches between the light and the dark theme and remembers the choice.
// The icon follows the theme with CSS: a moon in light mode, a sun in dark mode.
export default function ThemeButton() {

    function toggle() {
        const dark = document.documentElement.classList.toggle("dark")
        localStorage.setItem("theme", (dark) ? "dark" : "light")
    }

    return (
        <button className="size-11 rounded-lg flex items-center justify-center hover:bg-mint-soft cursor-pointer" onClick={toggle}
            aria-label="Switch between light and dark theme" title="Light / dark theme">
            <span className="dark:hidden"><Icon name="moon" size={22} /></span>
            <span className="hidden dark:inline"><Icon name="sun" size={22} /></span>
        </button>
    )

}
