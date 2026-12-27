"use client"

interface TabsProps {
    options: string[],
    value: string,
    onChange: (value: string) => void,
}


export default function Tabs({ options, value, onChange }: TabsProps) {

    return (
        <div className="inline-flex flex-wrap gap-1 bg-page rounded-[10px] p-1">
            {
                options.map((o) => (
                    <button key={o} type="button" onClick={() => onChange(o)}
                        className={(o == value)
                            ? "px-3.5 py-2 rounded-lg bg-primary text-white text-[13px] font-semibold cursor-pointer"
                            : "px-3.5 py-2 rounded-lg text-muted text-[13px] font-semibold hover:text-ink cursor-pointer"}>
                        {o}
                    </button>
                ))
            }
        </div>
    )

}
