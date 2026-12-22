'use client'

import { useDeferredValue, useMemo, useState } from 'react'
import { C, Controls, Panel, Plot, Readout, Slider, range, type Pt } from '../_shared/Plot'

// D2Q9 column of fluid at rest between two walls under gravity. The slope of ln(rho) should be -3g for every tau.
const E = [[0, 0], [1, 0], [0, 1], [-1, 0], [0, -1], [1, 1], [-1, 1], [-1, -1], [1, -1]]
const W = [4 / 9, 1 / 9, 1 / 9, 1 / 9, 1 / 9, 1 / 36, 1 / 36, 1 / 36, 1 / 36]
const OPP = [0, 3, 4, 1, 2, 7, 8, 5, 6]
const NY = 16
export type Scheme = 'Shan-Chen' | 'EDM' | 'Guo'

const feq = (q: number, r: number, v: number) => r * W[q] * (1 + 3 * E[q][1] * v + 4.5 * (E[q][1] * v) ** 2 - 1.5 * v * v)

export function slopeRatio(scheme: Scheme, tau: number, g: number, steps = 5000) {
  let f = Array.from({ length: 9 }, (_, q) => Array.from({ length: NY }, (_, i) => W[q] * Math.exp(-3 * g * (i - (NY - 1) / 2))))
  const rho = new Array<number>(NY).fill(1)
  for (let s = 0; s < steps; s++) {
    const out = f.map((a) => a.slice())
    for (let i = 0; i < NY; i++) {
      let r = 0
      let j = 0
      for (let q = 0; q < 9; q++) {
        r += f[q][i]
        j += E[q][1] * f[q][i]
      }
      rho[i] = r
      const F = -g * r
      const u = (j + F / 2) / r
      for (let q = 0; q < 9; q++) {
        const c = E[q][1]
        if (scheme === 'Shan-Chen') out[q][i] = f[q][i] - (f[q][i] - feq(q, r, (j + tau * F) / r)) / tau
        else if (scheme === 'EDM') out[q][i] = f[q][i] - (f[q][i] - feq(q, r, j / r)) / tau + feq(q, r, j / r - g) - feq(q, r, j / r)
        else out[q][i] = f[q][i] - (f[q][i] - feq(q, r, u)) / tau + (1 - 0.5 / tau) * W[q] * (3 * (c - u) * F + 9 * c * u * c * F)
      }
    }
    const nf = out.map((a) => a.slice())
    for (let q = 0; q < 9; q++)
      for (let i = 0; i < NY; i++) {
        const k = i - E[q][1]
        nf[q][i] = k < 0 || k >= NY ? out[OPP[q]][i] : out[q][k]
      }
    f = nf
  }
  const y = range(4, 11, 7)
  const my = 7.5
  const l = y.map((i) => Math.log(rho[i]))
  const ml = l.reduce((a, b) => a + b, 0) / l.length
  return y.reduce((a, yi, k) => a + (yi - my) * (l[k] - ml), 0) / y.reduce((a, yi) => a + (yi - my) ** 2, 0) / (-3 * g)
}

export function HydrostaticSlopeLab() {
  const [tau, setTau] = useState(1.5)
  const [g, setG] = useState(0.1)
  const [dt, dg] = [useDeferredValue(tau), useDeferredValue(g)]
  const v = useMemo(() => (['Shan-Chen', 'EDM', 'Guo'] as Scheme[]).map((s) => slopeRatio(s, dt, dg)), [dt, dg])
  const ts = range(0.55, 2, 60)
  const lo = Math.min(0.97, 1 - 3 * g * g * 2.1)
  return (
    <Panel>
      <Plot
        title="Density slope of a fluid at rest (exact value: 1)"
        x={{ min: 0.55, max: 2, label: 'relaxation time τ' }}
        y={{ min: lo, max: 1.02, label: 'slope / (−3g)' }}
        series={[
          { pts: ts.map((t): Pt => [t, 1 + 3 * g * g * (0.25 - (t - 0.5) ** 2)]), color: C.amber, label: 'Shan–Chen shift' },
          { pts: [[0.55, 1 + 0.75 * g * g], [2, 1 + 0.75 * g * g]], color: C.cyan, label: 'Guo' },
          { pts: [[0.55, 1], [2, 1]], color: C.green, dash: '6 4', label: 'EDM and exact' },
          { pts: [[tau, v[0]]], color: C.amber, dots: true },
          { pts: [[tau, v[2]]], color: C.cyan, dots: true },
          { pts: [[tau, v[1]]], color: C.green, dots: true },
        ]}
      />
      <Controls>
        <Slider label="τ" value={tau} min={0.6} max={2} step={0.05} onChange={setTau} />
        <Slider label="gravity g [lattice units]" value={g} min={0.02} max={0.12} step={0.01} onChange={setG} />
      </Controls>
      <Readout>
        Dots are D2Q9 runs in this page: Shan–Chen {v[0].toFixed(5)}, EDM {v[1].toFixed(5)}, Guo {v[2].toFixed(5)}. Lines are the fitted
        formulas in the post.
      </Readout>
    </Panel>
  )
}
