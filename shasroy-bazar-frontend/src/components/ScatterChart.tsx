"use client"

import { useState } from "react"
import { niceMax } from "@/lib/chartData"

export type Dot = {
    name: string,
    x: number,
    y: number,
    urgent: boolean,
}

interface ScatterChartProps {
    title: string,
    text: string,
    xName: string,
    yName: string,
    urgentName: string,
    normalName: string,
    dots: Dot[],
}

const urgentColor = "var(--color-chart-red)"
const normalColor = "var(--color-chart-green)"


// Scatter chart: one dot for each product, to see how two numbers go together
export default function ScatterChart({ title, text, xName, yName, urgentName, normalName, dots }: ScatterChartProps) {

    let [active, setActive] = useState<number>(-1)

    const right = niceMax(Math.max(...dots.map((d) => d.x), 1))
    const top = niceMax(Math.max(...dots.map((d) => d.y), 1))
    const steps = [0, 0.25, 0.5, 0.75, 1]

    // products on exactly the same spot share one dot
    const spots = dots.filter((d, index) => dots.findIndex((o) => o.x == d.x && o.y == d.y) == index)
        .map((d) => ({ ...d, names: dots.filter((o) => o.x == d.x && o.y == d.y).map((o) => o.name) }))

    return (
        <section className="card p-6">
            <h3 className="card-title">{title}</h3>
            <p className="text-[13px] text-muted mb-3">{(dots.length == 0) ? "No data yet." : text}</p>

            <div className="flex flex-wrap gap-x-5 gap-y-1 text-[13px] mb-5">
                <span className="flex items-center gap-2"><span className="size-2.5 rounded-full" style={{ background: urgentColor }}></span>{urgentName}</span>
                <span className="flex items-center gap-2"><span className="size-2.5 rounded-full" style={{ background: normalColor }}></span>{normalName}</span>
            </div>

            <p className="text-xs text-muted mb-3">↑ {yName}</p>
            <div className="flex gap-3">
                <div className="flex flex-col justify-between h-56 text-xs text-muted text-right -my-2">
                    {[...steps].reverse().map((s) => (<span key={s}>{(top * s).toLocaleString("en-US")}</span>))}
                </div>

                <div className="flex-1 min-w-0">
                    <div className="relative h-52 border-l border-b border-line">
                        {steps.slice(1).map((s) => (<span key={s} className="absolute inset-x-0 border-t border-line" style={{ bottom: s * 100 + "%" }}></span>))}
                        {
                            spots.map((d, index) => (
                                <button key={d.name + index} type="button" aria-label={d.names.join(", ") + ": " + xName + " " + d.x + ", " + yName + " " + d.y}
                                    className="absolute size-6 -ml-3 -mb-3 flex items-center justify-center rounded-full"
                                    style={{ left: d.x / right * 100 + "%", bottom: d.y / top * 100 + "%" }}
                                    onMouseEnter={() => setActive(index)} onMouseLeave={() => setActive(-1)} onFocus={() => setActive(index)} onBlur={() => setActive(-1)}>
                                    <span className={((active == index) ? "size-4" : "size-3") + " rounded-full border-2 border-surface box-content"} style={{ background: (d.urgent) ? urgentColor : normalColor }}></span>
                                </button>
                            ))
                        }
                        {
                            (active >= 0 && spots[active]) ? (
                                <span className="absolute z-10 rounded-lg bg-ink text-page text-xs px-3 py-2 max-w-56 pointer-events-none"
                                    style={{ bottom: Math.min(spots[active].y / top * 100, 60) + "%", ...((spots[active].x < right / 2) ? { left: "calc(" + spots[active].x / right * 100 + "% + 14px)" } : { right: "calc(" + (100 - spots[active].x / right * 100) + "% + 14px)" }) }}>
                                    <b className="block text-sm">{spots[active].names.join(", ")}</b>
                                    {xName}: {spots[active].x}<br />{yName}: {spots[active].y}
                                </span>
                            ) : (<></>)
                        }
                    </div>
                    <div className="flex justify-between text-xs text-muted mt-2">
                        {steps.map((s) => (<span key={s}>{(right * s).toLocaleString("en-US")}</span>))}
                    </div>
                    <p className="text-xs text-muted text-right mt-1">{xName} →</p>
                </div>
            </div>
        </section>
    )

}
