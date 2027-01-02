import type { Metadata } from "next";
import localFont from "next/font/local";
import { ToastProvider } from "@/components/Toast";
import "./globals.css";

// text
const dmSans = localFont({
  src: "./fonts/DMSans.woff2",
  weight: "100 1000",
  variable: "--font-dm-sans",
});

// headings
const frankRuhl = localFont({
  src: "./fonts/FrankRuhlLibre.woff2",
  weight: "300 900",
  variable: "--font-frank-ruhl",
});

export const metadata: Metadata = {
  // no title here: every page has its own, see components/PageTitle.tsx
  description: "Zone-based surplus food and medicine marketplace",
};

// Screens wider than 1920 px: the whole page is scaled up, so it fills the screen.
// Smaller screens are never scaled down, because that makes the text too small to read.
// There the pages use their own layout for that width.
const fitScreen = `
function fitScreen() {
    var width = window.innerWidth
    var zoom = Math.max(1, width / 1920)
    document.documentElement.style.zoom = String(zoom)
    // full-height pages divide by the zoom so they still fill the screen
    document.documentElement.style.setProperty("--zoom", String(zoom))
}
fitScreen()
window.addEventListener("resize", fitScreen)

// light or dark theme: the saved choice, otherwise the computer's setting
var theme = localStorage.getItem("theme") || (window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light")
document.documentElement.classList.toggle("dark", theme == "dark")

// the Back button can show a saved copy of a page from before the logout: load it again
window.addEventListener("pageshow", function (e) { if (e.persisted) location.reload() })
`

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${dmSans.variable} ${frankRuhl.variable} h-full antialiased`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: fitScreen }}></script>
      </head>
      <body className="min-h-full font-sans"><ToastProvider>{children}</ToastProvider></body>
    </html>
  );
}
