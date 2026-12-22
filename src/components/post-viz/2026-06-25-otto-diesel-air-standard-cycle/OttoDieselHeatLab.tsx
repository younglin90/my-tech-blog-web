'use client'

import { useMemo, useState } from 'react'
import { C, Controls, Panel, Plot, Readout, Slider, bisect, range, type Pt } from '../_shared/Plot'

// Air-standard Otto and Diesel cycles with constant cv or with vibrational cv(T).
const R = 287.05
const VIB: [number, number][] = [
  [0.79, 3393.5],
  [0.21, 2273.5],
]
const T1 = 300

const u = (T: number, real: boolean) => 2.5 * T + (real ? VIB.reduce((s, [x, th]) => s + (x * th) / Math.expm1(th / T), 0) : 0)
const ent = (T: number, real: boolean) =>
  2.5 * Math.log(T) +
  (real ? VIB.reduce((s, [x, th]) => s + x * (th / T / Math.expm1(th / T) - Math.log(-Math.expm1(-th / T))), 0) : 0)
const isentrope = (T: number, ratio: number, real: boolean) =>
  bisect((X) => ent(X, real) - ent(T, real) + Math.log(ratio), 50, 9000)

export function otto(r: number, q: number, real: boolean) {
  const T2 = isentrope(T1, 1 / r, real)
  const T3 = bisect((X) => u(X, real) - u(T2, real) - q / R, T2, 9000)
  const T4 = isentrope(T3, r, real)
  return { eta: 1 - ((u(T4, real) - u(T1, real)) * R) / q, pmax: (r * T3) / T1 }
}

export function diesel(r: number, q: number, real: boolean) {
  const T2 = isentrope(T1, 1 / r, real)
  const h = (T: number) => u(T, real) + T
  const T3 = bisect((X) => h(X) - h(T2) - q / R, T2, 9000)
  const T4 = isentrope(T3, (r * T2) / T3, real)
  return { eta: 1 - ((u(T4, real) - u(T1, real)) * R) / q, pmax: (r * T2) / T1 }
}

export function OttoDieselHeatLab() {
  const [r, setR] = useState(10)
  const [q, setQ] = useState(1.8)
  const Q = q * 1e6
  const curves = useMemo(() => {
    const rs = range(6, 30, 24)
    return {
      cold: rs.map((x): Pt => [x, 1 - x ** -0.4]),
      o: rs.map((x): Pt => [x, otto(x, Q, true).eta]),
      d: rs.filter((x) => x >= 10).map((x): Pt => [x, diesel(x, Q, true).eta]),
    }
  }, [Q])
  const now = useMemo(() => {
    const o = otto(r, Q, true)
    const rd = bisect((x) => diesel(x, Q, true).pmax - o.pmax, 5, 80)
    return { o, rd, d: diesel(rd, Q, true) }
  }, [r, Q])
  return (
    <Panel>
      <Plot
        title="Thermal efficiency against compression ratio"
        x={{ min: 6, max: 30, label: 'compression ratio r' }}
        y={{ min: 0.35, max: 0.8, label: 'efficiency' }}
        series={[
          { pts: curves.cold, color: C.gray, dash: '6 4', label: 'Otto, constant cv' },
          { pts: curves.o, color: C.amber, label: 'Otto, cv(T)' },
          { pts: curves.d, color: C.cyan, label: 'Diesel, cv(T)' },
          { pts: [[r, now.o.eta]], color: C.amber, dots: true },
          { pts: [[now.rd, now.d.eta]], color: C.cyan, dots: true },
        ]}
      />
      <Controls>
        <Slider label="Otto compression ratio" value={r} min={6} max={12} step={0.5} onChange={setR} />
        <Slider label="heat added [MJ/kg]" value={q} min={0.6} max={2.4} step={0.1} onChange={setQ} />
      </Controls>
      <Readout>
        Dots share the same peak pressure, {now.o.pmax.toFixed(0)} p₁. Otto r = {r}: {(100 * now.o.eta).toFixed(1)}%. Diesel r ={' '}
        {now.rd.toFixed(1)}: {(100 * now.d.eta).toFixed(1)}%.
      </Readout>
    </Panel>
  )
}
