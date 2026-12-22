'use client'

import { useMemo, useState } from 'react'
import { C, Controls, Panel, Plot, Readout, Slider, range, type Pt } from '../_shared/Plot'

// Falkner-Skan wedge flow with an isothermal wall: f''' + f f'' + beta (1 - f'^2) = 0, theta'' + Pr f theta' = 0.
const END = 9
const N = 900
const H = END / N

function shoot(beta: number, w: number, store?: number[][]) {
  let y = [0, 0, w]
  const rhs = (v: number[]) => [v[1], v[2], -v[0] * v[2] - beta * (1 - v[1] * v[1])]
  store?.push(y)
  for (let i = 0; i < N; i++) {
    const k1 = rhs(y)
    const k2 = rhs(y.map((v, j) => v + (H / 2) * k1[j]))
    const k3 = rhs(y.map((v, j) => v + (H / 2) * k2[j]))
    const k4 = rhs(y.map((v, j) => v + H * k3[j]))
    y = y.map((v, j) => v + (H / 6) * (k1[j] + 2 * k2[j] + 2 * k3[j] + k4[j]))
    if (y[1] < -0.01) return -1
    if (y[1] > 3) break
    store?.push(y)
  }
  return y[1] - 1
}

export function solveWedge(beta: number, Pr: number) {
  let lo = 0
  let hi = 1.6
  for (let i = 0; i < 50; i++) {
    const m = 0.5 * (lo + hi)
    if (shoot(beta, m) > 0) hi = m
    else lo = m
  }
  const w = 0.5 * (lo + hi)
  const sol: number[][] = []
  shoot(beta, w, sol)
  const fAt = (i: number) => (i <= N ? sol[Math.min(i, sol.length - 1)][0] : sol[sol.length - 1][0] + (i - N) * H)
  const total = Math.ceil(Math.max(1, 6 / Math.sqrt(Pr) / END) * N)
  let F = 0
  let area = 0
  let g0 = 1
  const cum = [0]
  for (let i = 1; i <= total; i++) {
    F += (H / 2) * (fAt(i - 1) + fAt(i))
    const g = Math.exp(-Pr * F)
    area += (H / 2) * (g0 + g)
    g0 = g
    cum.push(area)
  }
  return { w, q: 1 / area, ratio: 1 / (area * Pr * w), u: sol.map((v, i): Pt => [i * H, v[1]]), T: cum.map((v, i): Pt => [i * H, v / area]) }
}

export function WedgeFlowAnalogyLab() {
  const [beta, setBeta] = useState(-0.15)
  const [lp, setLp] = useState(0)
  const Pr = 10 ** lp
  const s = useMemo(() => solveWedge(beta, Pr), [beta, Pr])
  const curve = useMemo(() => [...range(-0.197, -0.1, 20), ...range(-0.09, 1, 22)].map((b): Pt => [b, solveWedge(b, Pr).ratio]), [Pr])
  return (
    <Panel>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 12 }}>
        <Plot
          w={420}
          title="Boundary-layer profiles"
          x={{ min: 0, max: 7, label: 'η' }}
          y={{ min: 0, max: 1.05, label: 'u/U and heat profile' }}
          series={[
            { pts: s.u, color: C.cyan, label: 'velocity' },
            { pts: s.T.filter((p) => p[0] <= 7), color: C.amber, label: 'temperature' },
          ]}
        />
        <Plot
          w={420}
          title="Heat transfer over friction"
          x={{ min: -0.2, max: 1, label: 'pressure-gradient parameter β' }}
          y={{ min: 0.1, max: 20, label: 'St / (Cf/2)', log: true, ticks: [0.1, 0.3, 1, 3, 10] }}
          series={[
            { pts: [[-0.2, 1], [1, 1]], color: C.gray, dash: '6 4', label: 'Reynolds analogy' },
            { pts: curve, color: C.pink, label: 'computed' },
            { pts: [[beta, s.ratio]], color: C.pink, dots: true },
          ]}
        />
      </div>
      <Controls>
        <Slider label="β (negative: pressure rises)" value={beta} min={-0.198} max={1} step={0.002} onChange={setBeta} />
        <Slider label="Prandtl number" value={lp} min={-1} max={1} step={0.05} onChange={setLp} show={Pr.toFixed(2)} />
      </Controls>
      <Readout>
        Wall slopes: velocity {s.w.toFixed(4)}, temperature {s.q.toFixed(4)}. St / (Cf/2) = {s.ratio.toFixed(3)}.
      </Readout>
    </Panel>
  )
}
