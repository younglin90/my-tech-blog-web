'use client'

import { useState } from 'react'
import { C, Controls, Panel, Plot, Readout, Slider, range, type Pt } from '../_shared/Plot'

// Steady chimney (one gas temperature) and the net draught while hot gas first fills an inverted siphon.
const g = 9.81
const rho = (T: number) => 101325 / (287.05 * T)
const To = 280
const D = 0.2
const K = 2.5

export function massFlow(T: number, H: number) {
  const dp = (rho(To) - rho(T)) * g * H
  const V = Math.sqrt((2 * dp) / (rho(T) * (1 + K + (0.03 * H) / D)))
  return { dp, m: (1000 * rho(T) * V * Math.PI * D * D) / 4 }
}
export function netDraught(front: number, cool: number, h = 0.7, T1 = 600) {
  const n = 1000
  const y = (s: number) => (rho(To) - rho(To + (T1 - To) * Math.exp(-s / cool))) * g * (s < h ? 1 : s < 2 * h ? -1 : 1)
  let sum = 0
  for (let i = 0; i < n; i++) sum += (y((front * i) / n) + y((front * (i + 1)) / n)) / 2
  return (sum * front) / n
}

export function DraughtFlowLab() {
  const [T, setT] = useState(560)
  const [cool, setCool] = useState(2)
  const s = massFlow(T, 6)
  const net = range(0, 5, 100).map((x): Pt => [x, netDraught(x, cool)])
  const low = netDraught(1.4, cool)
  return (
    <Panel>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 12 }}>
        <Plot
          w={420}
          title="Mass flow of a 6 m chimney"
          x={{ min: 280, max: 1000, label: 'flue gas temperature [K]' }}
          y={{ min: 0, max: 120, label: 'mass flow [g/s]' }}
          series={[
            { pts: range(281, 1000, 80).map((x): Pt => [x, massFlow(x, 6).m]), color: C.amber },
            { pts: [[T, s.m]], color: C.pink, dots: true },
          ]}
        >
          {(sx, sy) => <line x1={sx(560)} x2={sx(560)} y1={sy(0)} y2={sy(120)} stroke="#94a3b8" strokeDasharray="4 4" />}
        </Plot>
        <Plot
          w={420}
          title="Draught while the first hot gas moves in"
          x={{ min: 0, max: 5, label: 'path filled with hot gas [m]' }}
          y={{ min: -2, max: 14, label: 'net draught [Pa]' }}
          series={[
            { pts: net, color: C.cyan },
            { pts: [[1.4, low]], color: C.pink, dots: true },
          ]}
        >
          {(sx, sy) => (
            <>
              <rect x={sx(0.7)} width={sx(1.4) - sx(0.7)} y={sy(14)} height={sy(-2) - sy(14)} fill="rgba(248,113,113,0.14)" />
              <line x1={sx(0)} x2={sx(5)} y1={sy(0)} y2={sy(0)} stroke="#94a3b8" />
              <text x={sx(1.05)} y={sy(12.6)} fontSize={11} fill="#fca5a5" textAnchor="middle">
                down leg
              </text>
            </>
          )}
        </Plot>
      </div>
      <Controls>
        <Slider label="flue gas [K]" value={T} min={290} max={1000} step={10} onChange={setT} />
        <Slider label="cooling length [m]" value={cool} min={0.5} max={10} step={0.5} onChange={setCool} />
      </Controls>
      <Readout>
        Draught {s.dp.toFixed(1)} Pa, mass flow {s.m.toFixed(1)} g/s (largest at 560 K, twice the outdoor 280 K). At the bottom of the down leg
        the net draught is {low.toFixed(2)} Pa.
      </Readout>
    </Panel>
  )
}
