
interface InitialsProps {
    name: string,
    round?: boolean,
    gold?: boolean,
}


// The mint tile with two letters that Figma uses in place of photos
export default function Initials({ name, round, gold }: InitialsProps) {

    const words = name.trim().split(" ").filter((w) => w.length > 0)

    let letters: string = "?"

    if (words.length > 1) {
        letters = words[0].charAt(0) + words[1].charAt(0)
    }
    else if (words.length == 1) {
        letters = words[0].substring(0, 2)
    }

    return (
        <span className={"inline-flex items-center justify-center shrink-0 size-10.5 text-[13px] font-semibold uppercase "
            + ((round) ? "rounded-full " : "rounded-[10px] ")
            + ((gold) ? "bg-gold-tint text-gold-text" : "bg-mint text-primary")}>
            {letters}
        </span>
    )

}
