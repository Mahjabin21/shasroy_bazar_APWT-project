import { cookies } from "next/headers"
import CustomerFrame from "./CustomerFrame"
import ShellFrame from "./ShellFrame"
import ShowItem from "./ShowItem"


// Server Component: reads the login cookies and draws the right sidebar and top bar
export default async function Shell({ children }: { children: React.ReactNode }) {

    const cookieStore = await cookies()
    const role = cookieStore.get("role")?.value ?? "user"
    const name = decodeURIComponent(cookieStore.get("name")?.value ?? "")

    if (role == "user") {
        return (<CustomerFrame><ShowItem />{children}</CustomerFrame>)
    }

    return (
        <ShellFrame role={role} name={name}>
            <ShowItem />
            {children}
        </ShellFrame>
    )

}
