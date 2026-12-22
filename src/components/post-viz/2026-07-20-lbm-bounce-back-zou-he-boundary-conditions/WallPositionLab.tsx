'use client'

import { useState } from 'react'
import { C, Controls, Panel, Plot, Readout, Slider, range, type Pt } from '../_shared/Plot'

// Where the parabola of a body-force channel flow reaches zero with bounce-back walls.
// Line: closed form of the slip. Dots: D2Q9 runs with 10 fluid nodes (the script in the post).
export const wallDistance = (n: number, tau: number) => Math.sqrt((n * n) / 4 + (16 * (tau - 0.5) ** 2 - 3) / 12) - (n - 1) / 2
const SIM: Pt[] = [
  [0.55, 0.4753],
  [0.6, 0.4763],
  [0.8, 0.487],
  [0.933, 0.5],
  [1, 0.5083],
  [1.5, 0.6072],
  [2, 0.7678],
]

export function WallPositionLab() {
  const [tau, setTau] = useState(1.5)
  const [n, setN] = useState(10)
  const d = wallDistance(n, tau)
  const slip = (16 * (tau - 0.5) ** 2 - 3) / 3 / n ** 2
  const uAt = (y: number) => 1 - ((2 * (y - 0.5)) / n - 1) ** 2 + slip
  return (
    <Panel>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 12 }}>
        <Plot
          w={420}
          title="Wall position against τ"
          x={{ min: 0.5, max: 2, label: 'relaxation time τ' }}
          y={{ min: 0.4, max: 0.85, label: 'first node to wall [cells]' }}
          series={[
            { pts: [[0.5, 0.5], [2, 0.5]], color: C.gray, dash: '6 4', label: 'half a cell' },
            { pts: range(0.5, 2, 60).map((t): Pt => [t, wallDistance(n, t)]), color: C.cyan, label: 'closed form' },
            ...(n === 10 ? [{ pts: SIM, color: C.amber, dots: true, label: 'both walls, simulated' }] : []),
            { pts: [[tau, d]], color: C.pink, dots: true, label: 'selected' },
          ]}
        />
        <Plot
          w={420}
          title="Velocity near the lower wall"
          x={{ min: 0, max: 3.2, label: 'distance from the solid node [cells]' }}
          y={{ min: -0.1, max: 1, label: 'u / u₀' }}
          series={[
            { pts: range(0, 3.2, 60).map((y): Pt => [y, 1 - ((2 * (y - 0.5)) / n - 1) ** 2]), color: C.gray, dash: '6 4', label: 'wall at half a cell' },
            { pts: range(0, 3.2, 60).map((y): Pt => [y, uAt(y)]), color: C.cyan, label: 'BGK result' },
            { pts: [1, 2, 3].map((y): Pt => [y, uAt(y)]), color: C.cyan, dots: true },
          ]}
        >
          {(sx, sy) => <line x1={sx(0)} x2={sx(3.2)} y1={sy(0)} y2={sy(0)} stroke="#94a3b8" />}
        </Plot>
      </div>
      <Controls>
        <Slider label="τ" value={tau} min={0.51} max={2} step={0.01} onChange={setTau} />
        <Slider label="fluid nodes n" value={n} min={6} max={40} step={2} onChange={setN} />
      </Controls>
      <Readout>
        The velocity reaches zero {d.toFixed(4)} cells from the first fluid node. Slip at the half-cell wall: {(100 * slip).toFixed(2)}% of u₀.
      </Readout>
    </Panel>
  )
}
