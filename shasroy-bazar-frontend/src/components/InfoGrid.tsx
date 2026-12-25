
interface InfoGridProps {
    items: { label: string, value: string | number | null | undefined }[],
}


// Two-column box of small labels and values used in the detail panels
export default function InfoGrid({ items }: InfoGridProps) {

    return (
        <div className="grid grid-cols-2 gap-x-4 gap-y-3 bg-page rounded-xl p-4">
            {
                items.map((i) => (
                    <div key={i.label} className="min-w-0">
                        <p className="text-xs text-muted">{i.label}</p>
                        <p className="font-medium break-words">{i.value ?? "Not given"}</p>
                    </div>
                ))
            }
        </div>
    )

}
