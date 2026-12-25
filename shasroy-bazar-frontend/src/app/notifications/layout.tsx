import { Suspense } from "react"
import Shell from "@/components/Shell"


export default function NotificationsLayout({ children }: { children: React.ReactNode }) {
    return (
        <Suspense fallback={<p className="p-8">Loading...</p>}>
            <Shell>{children}</Shell>
        </Suspense>
    )
}
