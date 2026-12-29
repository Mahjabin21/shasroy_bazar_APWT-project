interface SubmitButtonProps {
    text: string,
    sending: boolean,
    sendingText?: string,
    className?: string,
}


// The main button of a form. It cannot be pressed again while the form is being sent.
export default function SubmitButton({ text, sending, sendingText = "Saving...", className = "btn btn-primary" }: SubmitButtonProps) {
    return <input className={className} type="submit" disabled={sending} value={(sending) ? sendingText : text}></input>
}
