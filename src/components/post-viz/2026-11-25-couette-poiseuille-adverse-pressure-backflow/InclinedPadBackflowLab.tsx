'use client'

import { useState } from 'react'
import { C, Controls, Panel, Plot, Readout, Slider, range, type Pt } from '../_shared/Plot'

// Infinitely wide inclined pad: the gap falls from K to 1. Load in units of mu U L^2 / h0^2.
export const load = (K: number) => 6 * (Math.log(K) / (K - 1) ** 2 - 2 / (K * K - 1))
// Pressure parameter at relative gap h (1 at the outlet). Flow rate Q = K / (K + 1).
export const gradientParam = (K: number, h: number) => 3 * (1 - (2 * K) / (K + 1) / h)

export function InclinedPadBackflowLab() {
  const [K, setK] = useState(2.2)
  const P = gradientParam(K, K)
  const u = (s: number) => 1 - s - P * s * (1 - s)
  const layer = P > 1 ? 1 - 1 / P : 0
  // P(h) = 1 where h = 3K / (K + 1).
  const along = P > 1 ? (K - (3 * K) / (K + 1)) / (K - 1) : 0
  return (
    <Panel>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 12 }}>
        <Plot
          w={420}
          title="Load of the pad"
          x={{ min: 1, max: 5, label: 'inlet gap / outlet gap, K' }}
          y={{ min: 0, max: 0.18, label: 'load h₀² / (μUL²)' }}
          series={[
            { pts: range(1.02, 5, 120).map((k): Pt => [k, load(k)]), color: C.cyan },
            { pts: [[K, load(K)]], color: C.pink, dots: true },
          ]}
        >
          {(sx, sy) => (
            <>
              <rect x={sx(2)} width={sx(5) - sx(2)} y={sy(0.18)} height={sy(0) - sy(0.18)} fill="rgba(248,113,113,0.1)" />
              <text x={sx(3.5)} y={sy(0.02)} fontSize={11} fill="#fca5a5" textAnchor="middle">
                backflow at the inlet
              </text>
              <line x1={sx(2.1887)} x2={sx(2.1887)} y1={sy(0)} y2={sy(0.18)} stroke="#94a3b8" strokeDasharray="4 4" />
            </>
          )}
        </Plot>
        <Plot
          w={420}
          title="Velocity across the inlet gap"
          x={{ min: -0.35, max: 1, label: 'u / U' }}
          y={{ min: 0, max: 1, label: 'height above the moving wall / h' }}
          series={[
            { pts: range(0, 1, 100).map((s): Pt => [u(s), s]), color: C.cyan, label: 'inlet' },
            { pts: [[1, 0], [0, 1]], color: C.gray, dash: '6 4', label: 'no pressure gradient' },
          ]}
        >
          {(sx, sy) => <line x1={sx(0)} x2={sx(0)} y1={sy(0)} y2={sy(1)} stroke="#94a3b8" />}
        </Plot>
      </div>
      <Controls>
        <Slider label="gap ratio K" value={K} min={1.1} max={5} step={0.05} onChange={setK} />
      </Controls>
      <Readout>
        Load {load(K).toFixed(5)}, inlet pressure parameter P = {P.toFixed(3)}.{' '}
        {P > 1
          ? `Backflow fills the last ${(100 * layer).toFixed(1)}% of the inlet gap and the first ${(100 * along).toFixed(1)}% of the pad.`
          : 'No backflow.'}
      </Readout>
    </Panel>
  )
}
