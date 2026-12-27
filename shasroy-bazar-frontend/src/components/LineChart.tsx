"use client"

import { useState } from "react"
import { ChartPoint, niceMax } from "@/lib/chartData"


interface LineChartProps {
    title: string,
    text: string,
    unit?: string,
    points: ChartPoint[],
}


// Line chart for something that changes over time. Drawn with a plain SVG.
export default function LineChart({ title, text, unit, points }: LineChartProps) {

    // index of the day under the mouse, -1 when there is none
    let [active, setActive] = useState<number>(-1)

    const top = niceMax(Math.max(...points.map((p) => p.value)))
    const isEmpty = points.every((p) => p.value == 0)

    // positions in percent of the drawing area
    const x = (index: number) => index / (points.length - 1) * 100
    const y = (value: number) => 100 - value / top * 100

    const show = (value: number) => ((unit) ? unit + " " : "") + value.toLocaleString("en-US", { maximumFractionDigits: 2 })
    const line = points.map((p, index) => x(index) + "," + y(p.value)).join(" ")

    // about 4 dates fit under the line
    const every = Math.ceil(points.length / 4)

    return (
        <section className="card p-6">
            <h3 className="card-title">{title}</h3>
            <p className="text-[13px] text-muted mb-5">{(isEmpty) ? "No data yet." : text}</p>

            <div className="flex gap-3">
                <div className="flex flex-col justify-between h-76 text-xs text-muted text-right -my-2">
                    {[top, top * 0.75, top * 0.5, top * 0.25, 0].map((v) => (<span key={v}>{v.toLocaleString("en-US")}</span>))}
                </div>

                <div className="flex-1 min-w-0">
                    <div className="relative h-72" onMouseLeave={() => setActive(-1)}
                        onPointerMove={(e) => {
                            const box = e.currentTarget.getBoundingClientRect()
                            const index = Math.round((e.clientX - box.left) / box.width * (points.length - 1))
                            setActive(Math.min(Math.max(index, 0), points.length - 1))
                        }}>
                        <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 size-full overflow-visible" role="img"
                            aria-label={title + ": " + points.map((p) => p.label + " " + show(p.value)).join(", ")}>
                            {[0, 25, 50, 75, 100].map((g) => (<line key={g} x1="0" x2="100" y1={g} y2={g} className="stroke-line" vectorEffect="non-scaling-stroke" />))}
                            <polygon points={"0,100 " + line + " 100,100"} className="fill-primary opacity-10" />
                            <polyline points={line} fill="none" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" className="stroke-primary" vectorEffect="non-scaling-stroke" />
                        </svg>

                        {
                            (active >= 0) ? (
                                <>
                                    <span className="absolute inset-y-0 w-px bg-muted/50" style={{ left: x(active) + "%" }}></span>
                                    <span className="absolute size-3 -ml-1.5 -mt-1.5 rounded-full bg-primary border-2 border-surface" style={{ left: x(active) + "%", top: y(points[active].value) + "%" }}></span>
                                    <span className="absolute -top-3 z-10 rounded-lg bg-ink text-page text-xs px-3 py-2 whitespace-nowrap pointer-events-none"
                                        style={(active < points.length / 2) ? { left: "calc(" + x(active) + "% + 10px)" } : { right: "calc(" + (100 - x(active)) + "% + 10px)" }}>
                                        {points[active].label}<b className="block text-sm">{show(points[active].value)}</b>
                                    </span>
                                </>
                            ) : (<></>)
                        }
                    </div>

                    <div className="relative h-5 mt-2 text-xs text-muted">
                        {
                            points.map((p, index) => (
                                ((points.length - 1 - index) % every == 0) ? (
                                    <span key={p.label} className="absolute whitespace-nowrap" style={(index == points.length - 1) ? { right: 0 } : { left: x(index) + "%", transform: (index == 0) ? "none" : "translateX(-50%)" }}>{p.label}</span>
                                ) : (<span key={p.label}></span>)
                            ))
                        }
                    </div>
                </div>
            </div>
        </section>
    )

}
