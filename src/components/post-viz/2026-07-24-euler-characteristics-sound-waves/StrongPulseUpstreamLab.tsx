'use client'

import { useDeferredValue, useMemo, useState } from 'react'
import { C, Controls, Panel, Plot, Readout, Slider, bisect, range, type Pt } from '../_shared/Plot'

// 1D Euler equations, MUSCL-Hancock + HLLC. A block of high pressure sits in a uniform stream.
const G = 1.4
type S3 = [number, number, number]

function hllc([rl, ul, pl]: S3, [rr, ur, pr]: S3): S3 {
  const cl = Math.sqrt((G * pl) / rl)
  const cr = Math.sqrt((G * pr) / rr)
  const sl = Math.min(ul - cl, ur - cr)
  const sr = Math.max(ul + cl, ur + cr)
  const sm = (pr - pl + rl * ul * (sl - ul) - rr * ur * (sr - ur)) / (rl * (sl - ul) - rr * (sr - ur))
  const left = sm >= 0
  const [r, u, p, s] = left ? [rl, ul, pl, sl] : [rr, ur, pr, sr]
  const E = p / (G - 1) + (r * u * u) / 2
  const F: S3 = [r * u, r * u * u + p, (E + p) * u]
  if ((left && sl >= 0) || (!left && sr <= 0)) return F
  const a = (r * (s - u)) / (s - sm)
  const Us: S3 = [a, a * sm, a * (E / r + (sm - u) * (sm + p / (r * (s - u))))]
  const U: S3 = [r, r * u, E]
  return [0, 1, 2].map((k) => F[k] + s * (Us[k] - U[k])) as S3
}

export function run(M: number, ratio: number, width: number, times: number[], n = 480) {
  const x0 = -3.5
  const h = 7 / n
  const xs = Array.from({ length: n }, (_, i) => x0 + (i + 0.5) * h)
  const p0 = 1 / G
  let V: S3[] = xs.map((x) => [1, M, Math.abs(x) < width ? ratio * p0 : p0])
  let t = 0
  const out: Pt[][] = []
  for (const T of times) {
    while (t < T - 1e-12) {
      const vmax = Math.max(...V.map(([r, u, p]) => Math.abs(u) + Math.sqrt((G * p) / r)))
      const dt = Math.min((0.45 * h) / vmax, T - t)
      const lam = dt / h
      const L: S3[] = []
      const Rr: S3[] = []
      for (let i = 0; i < n; i++) {
        const s = [0, 1, 2].map((k) => {
          if (i === 0 || i === n - 1) return 0
          const a = V[i][k] - V[i - 1][k]
          const b = V[i + 1][k] - V[i][k]
          return a * b > 0 ? Math.sign(a) * Math.min(Math.abs(a), Math.abs(b)) : 0
        })
        const [r, u, p] = V[i]
        const half = [-(u * s[0] + r * s[1]), -(u * s[1] + s[2] / r), -(u * s[2] + G * p * s[1])].map((d) => (d * lam) / 2)
        L.push(V[i].map((v, k) => v + half[k] + s[k] / 2) as S3)
        Rr.push(V[i].map((v, k) => v + half[k] - s[k] / 2) as S3)
      }
      const F: S3[] = []
      for (let i = 0; i < n - 1; i++) F.push(hllc(L[i], Rr[i + 1]))
      V = V.map((v, i) => {
        if (i === 0 || i === n - 1) return v
        const [r, u, p] = v
        const U = [r, r * u, p / (G - 1) + (r * u * u) / 2].map((q, k) => q - lam * (F[i][k] - F[i - 1][k]))
        const un = U[1] / U[0]
        return [U[0], un, (G - 1) * (U[2] - (U[0] * un * un) / 2)] as S3
      })
      t += dt
    }
    out.push(xs.map((x, i): Pt => [x, V[i][2] / p0]))
  }
  return out
}

export function shockMach(ratio: number) {
  const f = (s: number) =>
    (s - 1) * Math.sqrt(2 / G / ((G + 1) * s + G - 1)) - (2 / (G - 1)) * Math.sqrt(ratio) * (1 - (s / ratio) ** ((G - 1) / 2 / G))
  return Math.sqrt(1 + ((G + 1) / 2 / G) * (bisect(f, 1, ratio) - 1))
}

export function StrongPulseUpstreamLab() {
  const [M, setM] = useState(1.2)
  const [ratio, setRatio] = useState(3)
  const [width, setWidth] = useState(0.5)
  const [dM, dq, dw] = [useDeferredValue(M), useDeferredValue(ratio), useDeferredValue(width)]
  const [a, b, c] = useMemo(() => run(dM, dq, dw, [0.3, 0.8, 1.5]), [dM, dq, dw])
  const curve = useMemo(() => range(1.02, 10, 60).map((q): Pt => [q, shockMach(q)]), [])
  const ms = shockMach(ratio)
  const front = c.find((p) => p[1] > 1.002)
  return (
    <Panel>
      <Plot
        title={`Pressure in a Mach ${M.toFixed(2)} stream (flow goes right)`}
        x={{ min: -2.2, max: 3.4, label: 'x' }}
        y={{ min: 0.4, max: Math.max(1.3, ratio * 1.05), label: 'p / p₁' }}
        series={[
          { pts: [[-9, 1], [-width, 1], [-width, ratio], [width, ratio], [width, 1], [9, 1]], color: C.gray, dash: '6 4', label: 't = 0' },
          { pts: a, color: C.violet, label: 't = 0.3' },
          { pts: b, color: C.cyan, label: 't = 0.8' },
          { pts: c, color: C.amber, label: 't = 1.5' },
        ]}
      />
      <Plot
        h={220}
        title="Mach number of the shock that leaves the block (equal density)"
        x={{ min: 1, max: 10, label: 'initial pressure ratio p₄/p₁' }}
        y={{ min: 1, max: 2.2, label: 'shock Mach number' }}
        series={[
          { pts: [[1, M], [10, M]], color: C.gray, dash: '6 4', label: 'stream Mach number' },
          { pts: curve, color: C.pink, label: 'exact shock tube' },
          { pts: [[ratio, ms]], color: C.pink, dots: true },
        ]}
      />
      <Controls>
        <Slider label="stream Mach number" value={M} min={0} max={1.6} step={0.05} onChange={setM} />
        <Slider label="pressure ratio" value={ratio} min={1.05} max={10} step={0.05} onChange={setRatio} />
        <Slider label="half width of the block" value={width} min={0.05} max={0.6} step={0.05} onChange={setWidth} />
      </Controls>
      <Readout>
        First front speed M − Ms = {(M - ms).toFixed(3)}, so it moves {M < ms ? 'upstream' : 'downstream'}. At t = 1.5 the left front is at x ={' '}
        {front ? front[0].toFixed(2) : 'n/a'} (block edge at {(-width).toFixed(2)}).
      </Readout>
    </Panel>
  )
}
