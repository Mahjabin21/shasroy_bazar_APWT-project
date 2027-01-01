
interface StepperProps {
    value: number,
    label: string,
    onChange: (value: number) => void,
}


// "-  2  +" quantity control
export default function Stepper({ value, label, onChange }: StepperProps) {

    return (
        <div className="inline-flex items-center h-11 rounded-[10px] bg-cream">
            <button type="button" className="w-10 h-full text-lg font-semibold cursor-pointer disabled:opacity-35" aria-label={"Less: " + label} disabled={value <= 1} onClick={() => onChange(value - 1)}>−</button>
            <input className="w-12 h-full bg-transparent text-center font-semibold [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none" type="number" min="1" aria-label={label} value={value || ""} onChange={(e) => onChange(Number(e.target.value))}></input>
            <button type="button" className="w-10 h-full text-lg font-semibold cursor-pointer" aria-label={"More: " + label} onClick={() => onChange(value + 1)}>+</button>
        </div>
    )

}
