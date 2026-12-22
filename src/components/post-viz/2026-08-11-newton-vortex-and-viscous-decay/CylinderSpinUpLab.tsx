'use client'

import { useMemo, useState } from 'react'
import { C, Controls, Panel, Plot, Readout, Slider, range, type Pt } from '../_shared/Plot'

// A long cylinder of radius a starts to spin at t = 0. Time in units of a^2/nu, speed in units of the wall speed.
export function spinUp(T: number, n = 500, steps = 500): Pt[] {
  const X = Math.log(400)
  const h = X / n
  const r = Array.from({ length: n + 1 }, (_, i) => Math.exp(i * h))
  let u: number[] = r.map((_, i) => (i === 0 ? 1 : 0))
  const ts = [0, ...Array.from({ length: steps }, (_, i) => 1e-4 * (T / 1e-4) ** (i / (steps - 1)))]
  const c = new Array<number>(n + 1)
  for (let s = 1; s < ts.length; s++) {
    const k = ts[s] - ts[s - 1]
    const e = -k / (h * h)
    const d = new Array<number>(n + 1).fill(0)
    c[0] = 0
    d[0] = 1
    for (let i = 1; i < n; i++) {
      const b = r[i] * r[i] - 2 * e + k
      const m = b - e * c[i - 1]
      c[i] = e / m
      d[i] = (r[i] * r[i] * u[i] - e * d[i - 1]) / m
    }
    const v = new Array<number>(n + 1).fill(0)
    for (let i = n - 1; i >= 1; i--) v[i] = d[i] - c[i] * v[i + 1]
    v[0] = 1
    u = v
  }
  return u.map((q, i): Pt => [r[i], q])
}

export function CylinderSpinUpLab() {
  const [lt, setLt] = useState(1)
  const t = 10 ** lt
  const p = useMemo(() => spinUp(t), [t])
  const at = (R: number) => {
    const i = p.findIndex((q) => q[0] >= R)
    const [a, b] = [p[i - 1], p[i]]
    return a[1] + ((Math.log(R) - Math.log(a[0])) / (Math.log(b[0]) - Math.log(a[0]))) * (b[1] - a[1])
  }
  return (
    <Panel>
      <Plot
        title="Swirl speed around a cylinder that started at t = 0"
        x={{ min: 1, max: 100, label: 'r / a (log scale)', log: true, ticks: [1, 2, 5, 10, 20, 50, 100] }}
        y={{ min: 0.002, max: 1.2, label: 'u / u(wall)', log: true, ticks: [0.01, 0.1, 1] }}
        series={[
          { pts: range(0, 2, 40).map((e): Pt => [10 ** e, 10 ** -e]), color: C.gray, dash: '6 4', label: 'steady state, 1/r' },
          { pts: p.filter((q) => q[1] > 1e-5), color: C.cyan, label: 'computed' },
          { pts: [2, 5, 10].map((R): Pt => [R, at(R)]), color: C.pink, dots: true },
        ]}
      />
      <Controls>
        <Slider label="time [a²/ν]" value={lt} min={-1} max={3} step={0.1} onChange={setLt} show={t < 10 ? t.toFixed(2) : t.toFixed(0)} />
      </Controls>
      <Readout>
        Share of the 1/r value reached: {[2, 5, 10].map((R) => `r = ${R}a: ${(100 * R * at(R)).toFixed(1)}%`).join(', ')}.
      </Readout>
    </Panel>
  )
}
