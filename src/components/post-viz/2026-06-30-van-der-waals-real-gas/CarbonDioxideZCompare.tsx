'use client'

import { useState } from 'react'
import { C, Controls, Panel, Plot, Readout, Slider, range, type Pt } from '../_shared/Plot'

// CO2 at 320 K. Dots: density from the NIST Chemistry WebBook (Span-Wagner). Lines: cubic equations of state.
const Tc = 304.1282
const pc = 7.3773
const om = 0.22394
const T = 320
const NIST: Pt[] = [
  [1, 17.234],
  [2, 36.063],
  [4, 80.306],
  [6, 139.11],
  [8, 231.91],
  [10, 448.28],
  [12, 632.21],
  [15, 726.83],
  [20, 802.33],
]
const RT_M = (8.314462618 * T) / 44.0095e-3
const zOf = ([p, rho]: Pt) => (p * 1e6) / (rho * RT_M)

// Largest real root of Z^3 + a Z^2 + b Z + c (one real root above Tc).
function root(a: number, b: number, c: number) {
  let z = 1.2
  for (let i = 0; i < 80; i++) {
    const f = ((z + a) * z + b) * z + c
    const d = (3 * z + 2 * a) * z + b
    z -= Math.abs(d) > 1e-9 ? f / d : 1e-3
  }
  if (Math.abs(((z + a) * z + b) * z + c) < 1e-9) return z
  let lo = 0.05
  let hi = 1.3
  for (let i = 0; i < 80; i++) {
    const m = 0.5 * (lo + hi)
    if (((m + a) * m + b) * m + c > 0) hi = m
    else lo = m
  }
  return 0.5 * (lo + hi)
}
export function zVdw(p: number) {
  const A = ((27 / 64) * (p / pc)) / (T / Tc) ** 2
  const B = p / pc / (T / Tc) / 8
  return root(-(1 + B), A, -A * B)
}
export function zPr(p: number) {
  const k = 0.37464 + 1.54226 * om - 0.26992 * om * om
  const al = (1 + k * (1 - Math.sqrt(T / Tc))) ** 2
  const A = (0.45724 * al * (p / pc)) / (T / Tc) ** 2
  const B = (0.0778 * (p / pc)) / (T / Tc)
  return root(-(1 - B), A - 3 * B * B - 2 * B, -(A * B - B * B - B ** 3))
}

export function CarbonDioxideZCompare() {
  const [i, setI] = useState(6)
  const p = NIST[i][0]
  const ps = range(0.2, 20, 99)
  const zn = zOf(NIST[i])
  const err = (z: number) => `${(100 * (zn / z - 1)).toFixed(1)}%`
  return (
    <Panel>
      <Plot
        title="Compressibility factor of CO₂ at 320 K"
        x={{ min: 0, max: 20, label: 'pressure [MPa]' }}
        y={{ min: 0.2, max: 1.05, label: 'Z' }}
        series={[
          { pts: [[0, 1], [20, 1]], color: C.gray, dash: '6 4', label: 'ideal gas' },
          { pts: ps.map((q): Pt => [q, zVdw(q)]), color: C.amber, label: 'van der Waals' },
          { pts: ps.map((q): Pt => [q, zPr(q)]), color: C.cyan, label: 'Peng–Robinson' },
          { pts: NIST.map((d): Pt => [d[0], zOf(d)]), color: C.pink, dots: true, label: 'NIST WebBook' },
        ]}
      >
        {(sx, sy) => <line x1={sx(p)} x2={sx(p)} y1={sy(0.2)} y2={sy(1.05)} stroke="#e2e8f0" strokeDasharray="3 3" />}
      </Plot>
      <Controls>
        <Slider label="pressure [MPa]" value={i} min={0} max={8} step={1} onChange={setI} show={String(p)} />
      </Controls>
      <Readout>
        Z = {zn.toFixed(4)} (NIST). Density error: ideal gas {err(1)}, van der Waals {err(zVdw(p))}, Peng–Robinson {err(zPr(p))}.
      </Readout>
    </Panel>
  )
}
