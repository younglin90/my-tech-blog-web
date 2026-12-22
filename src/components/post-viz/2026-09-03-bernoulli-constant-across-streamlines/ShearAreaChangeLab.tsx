'use client'

import { useState } from 'react'
import { C, Controls, Panel, Plot, Readout, Slider, range, type Pt } from '../_shared/Plot'

// Inviscid shear flow u = 1 + b (y - 1/2) through a change of height. Vorticity stays with the streamlines, density is 1.
export function section(b: number, h: number) {
  const a = 1 / h
  const uw = a - (b * h) / 2
  if (uw < 0) return null
  const p = ((1 - b / 2) ** 2 - uw * uw) / 2
  const area = p + a * a / 2 + (b * b * h * h) / 24
  // Mean of P0 u over mean of u, with u linear in y.
  const v2 = (b * b * h * h) / 12
  const mass = p + (a ** 3 + 3 * a * v2) / 2 / a
  return { a, p, area, mass }
}

export function ShearAreaChangeLab() {
  const [b, setB] = useState(1)
  const [h, setH] = useState(1.2)
  const one = section(b, 1)
  const two = section(b, h)
  const loss = (x: number, key: 'area' | 'mass') => {
    const s = section(b, x)
    return s && one ? 2 * (one[key] - s[key]) : NaN
  }
  const u2 = (y: number) => 1 / h + b * (y - h / 2)
  return (
    <Panel>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 12 }}>
        <Plot
          w={420}
          title="Velocity before and after"
          x={{ min: -0.2, max: 3, label: 'u / U₁' }}
          y={{ min: 0, max: 1.6, label: 'y / h₁' }}
          series={[
            { pts: [[1 - b / 2, 0], [1 + b / 2, 1]], color: C.gray, dash: '6 4', label: 'section 1' },
            { pts: [[u2(0), 0], [u2(h), h]], color: two ? C.cyan : C.red, label: 'section 2' },
          ]}
        />
        <Plot
          w={420}
          title="Apparent loss of total pressure"
          x={{ min: 0.4, max: 1.6, label: 'height ratio h₂/h₁' }}
          y={{ min: -0.4, max: 0.4, label: 'loss / (½ρU₁²)' }}
          series={[
            { pts: range(0.4, 1.6, 120).map((x): Pt => [x, loss(x, 'area')]), color: C.amber, label: 'area average' },
            { pts: range(0.4, 1.6, 120).map((x): Pt => [x, loss(x, 'mass')]), color: C.green, label: 'mass average' },
            ...(two ? [{ pts: [[h, loss(h, 'area')]] as Pt[], color: C.amber, dots: true }] : []),
          ]}
        />
      </div>
      <Controls>
        <Slider label="shear b" value={b} min={0} max={1.8} step={0.1} onChange={setB} />
        <Slider label="h₂/h₁" value={h} min={0.4} max={1.6} step={0.05} onChange={setH} />
      </Controls>
      <Readout>
        {two
          ? `Area average: ${loss(h, 'area') >= 0 ? '+' : ''}${loss(h, 'area').toFixed(4)}. Mass average: ${Math.abs(loss(h, 'mass')).toFixed(4)}. No friction in this flow.`
          : 'The slow wall streamline stops before this height, so no attached inviscid solution exists.'}{' '}
        {b > 0 && `Limit: h₂/h₁ = ${Math.sqrt(2 / b).toFixed(3)}.`}
      </Readout>
    </Panel>
  )
}
