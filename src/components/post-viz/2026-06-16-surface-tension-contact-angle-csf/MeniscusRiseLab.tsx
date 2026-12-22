'use client'

import { useMemo, useState } from 'react'
import { C, Controls, Panel, Plot, Readout, Slider, type Pt } from '../_shared/Plot'

// Axisymmetric Young-Laplace meniscus in a tube, compared with Jurin's height. Water at 20 C.
const L = Math.sqrt(0.0728 / (998.2 * 9.81)) * 1e3 // capillary length [mm]

export function profile(h: number, phiWall: number, a: number): Pt[] {
  const ds = a / 400
  const f = (r: number, z: number, p: number): [number, number, number] => [
    Math.cos(p),
    Math.sin(p),
    (h + z) / (L * L) - (r > 1e-9 ? Math.sin(p) / r : h / (2 * L * L)),
  ]
  let r = 0
  let z = 0
  let p = 0
  const pts: Pt[] = [[0, h]]
  for (let i = 0; i < 40000; i++) {
    const k1 = f(r, z, p)
    const k2 = f(r + (ds / 2) * k1[0], z + (ds / 2) * k1[1], p + (ds / 2) * k1[2])
    const k3 = f(r + (ds / 2) * k2[0], z + (ds / 2) * k2[1], p + (ds / 2) * k2[2])
    const k4 = f(r + ds * k3[0], z + ds * k3[1], p + ds * k3[2])
    const d = [0, 1, 2].map((j) => (ds / 6) * (k1[j] + 2 * k2[j] + 2 * k3[j] + k4[j]))
    if (p + d[2] >= phiWall) {
      const t = (phiWall - p) / d[2]
      pts.push([r + t * d[0], h + z + t * d[1]])
      break
    }
    r += d[0]
    z += d[1]
    p += d[2]
    if (i % 8 === 0) pts.push([r, h + z])
  }
  return pts
}

export function rise(a: number, theta: number) {
  const pw = ((90 - theta) * Math.PI) / 180
  const hj = (2 * L * L * Math.cos((theta * Math.PI) / 180)) / a
  let lo = Math.log(hj) - 1.5 * (a / L) ** 1.2 - 0.6
  let hi = Math.log(hj) + 0.05
  for (let i = 0; i < 34; i++) {
    const m = 0.5 * (lo + hi)
    const pts = profile(Math.exp(m), pw, a)
    if (pts[pts.length - 1][0] > a) lo = m
    else hi = m
  }
  const h = Math.exp(0.5 * (lo + hi))
  return { h, hj, pts: profile(h, pw, a) }
}

export function MeniscusRiseLab() {
  const [a, setA] = useState(2)
  const [theta, setTheta] = useState(0)
  const { h, hj, pts } = useMemo(() => rise(a, theta), [a, theta])
  const top = Math.max(hj, pts[pts.length - 1][1]) * 1.15
  const side = pts.map(([r, z]): Pt => [-r, z]).reverse()
  return (
    <Panel>
      <Plot
        title="Meniscus in a round glass tube (water, 20 °C)"
        x={{ min: -a * 1.15, max: a * 1.15, label: 'radius [mm]' }}
        y={{ min: 0, max: top, label: 'height above the outer level [mm]' }}
        series={[
          { pts: [...side, ...pts], color: C.cyan, width: 3, label: 'Young–Laplace solution' },
          { pts: [[-a, hj], [a, hj]], color: C.amber, dash: '6 4', label: 'Jurin height' },
          { pts: [[-a, 0], [-a, top]], color: C.gray, width: 3 },
          { pts: [[a, 0], [a, top]], color: C.gray, width: 3 },
        ]}
      />
      <Controls>
        <Slider label="tube radius [mm]" value={a} min={0.2} max={5} step={0.1} onChange={setA} />
        <Slider label="contact angle [deg]" value={theta} min={0} max={75} step={5} onChange={setTheta} />
      </Controls>
      <Readout>
        Centre height {h.toFixed(3)} mm, Jurin {hj.toFixed(3)} mm: Jurin is {(100 * (hj / h - 1)).toFixed(1)}% too high. Radius / capillary
        length = {(a / L).toFixed(2)}.
      </Readout>
    </Panel>
  )
}
