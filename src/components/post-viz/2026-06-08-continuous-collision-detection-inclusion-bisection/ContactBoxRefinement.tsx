'use client'

import { useMemo, useState } from 'react'
import { C, Controls, Panel, Readout, Slider } from '../_shared/Plot'

// Search over (t, s): t is time, s is the position along the segment.
// A box is kept while the hull of its four corner gaps still contains the origin.
type V = [number, number]
type Q = [V, V, V, V, V, V]
const A0: V = [-0.5, -0.75]
const B0: V = [0.25, 0.75]
const A1: V = [0.5, -0.5]
const B1: V = [-0.25, 0.5]
const D: V = [0.875, -0.25]

export function scene(t: number, s: number): Q {
  const at = (a: V, b: V): V => [(1 - t) * a[0] + t * b[0], (1 - t) * a[1] + t * b[1]]
  const a = at(A0, A1)
  const b = at(B0, B1)
  const c: V = [(1 - s) * a[0] + s * b[0], (1 - s) * a[1] + s * b[1]]
  return [A0, B0, [c[0] - t * D[0], c[1] - t * D[1]], A1, B1, [c[0] + (1 - t) * D[0], c[1] + (1 - t) * D[1]]]
}

export function refine(q: Q, depth: number) {
  const [a0, b0, p0, a1, b1, p1] = q
  const gap = (t: number, s: number, k: 0 | 1) =>
    p0[k] + t * (p1[k] - p0[k]) - (1 - s) * (a0[k] + t * (a1[k] - a0[k])) - s * (b0[k] + t * (b1[k] - b0[k]))
  const eps = 64 * 2 ** -53
  let boxes = [[0, 1, 0, 1]]
  const dropped: number[][] = []
  let tests = 0
  for (let d = 0; d <= depth; d++) {
    const keep = boxes.filter(([t0, t1, s0, s1]) => {
      tests++
      const ok = ([0, 1] as const).every((k) => {
        const g = [gap(t0, s0, k), gap(t0, s1, k), gap(t1, s0, k), gap(t1, s1, k)]
        return Math.min(...g) <= eps && Math.max(...g) >= -eps
      })
      if (!ok) dropped.push([t0, t1, s0, s1])
      return ok
    })
    boxes = keep
    if (d === depth) break
    boxes = keep.flatMap(([t0, t1, s0, s1]) =>
      d % 2 === 0
        ? [
            [t0, (t0 + t1) / 2, s0, s1],
            [(t0 + t1) / 2, t1, s0, s1],
          ]
        : [
            [t0, t1, s0, (s0 + s1) / 2],
            [t0, t1, (s0 + s1) / 2, s1],
          ],
    )
  }
  return { boxes, dropped, tests }
}

export function ContactBoxRefinement() {
  const [t, setT] = useState(0.5)
  const [s, setS] = useState(0.375)
  const [depth, setDepth] = useState(8)
  const { q, r } = useMemo(() => {
    const sc = scene(t, s)
    return { q: sc, r: refine(sc, depth) }
  }, [t, s, depth])
  const S = 260
  const px = (v: V): V => [140 + v[0] * 105, 150 - v[1] * 105]
  const seg = (a: V, b: V, col: string, dash?: string, w = 2) => {
    const [x1, y1] = px(a)
    const [x2, y2] = px(b)
    return <line x1={x1} y1={y1} x2={x2} y2={y2} stroke={col} strokeDasharray={dash} strokeWidth={w} />
  }
  const mid = (a: V, b: V): V => [(1 - t) * a[0] + t * b[0], (1 - t) * a[1] + t * b[1]]
  const hit = px(mid(q[2], q[5]))
  const last = r.boxes.reduce((m, b) => [Math.min(m[0], b[0]), Math.max(m[1], b[1])], [1, 0])
  return (
    <Panel>
      <svg viewBox="0 0 640 320" role="img" aria-label="Motion of a point and a segment, and the boxes kept in the search over time and position" style={{ width: '100%', display: 'block' }}>
        <text x={20} y={18} fontSize={13} fill="#e2e8f0">motion</text>
        {seg(q[0], q[1], '#64748b', '4 4')}
        {seg(q[3], q[4], '#64748b', '4 4')}
        {seg(mid(q[0], q[3]), mid(q[1], q[4]), C.cyan, undefined, 3)}
        {seg(q[2], q[5], C.amber, '2 4')}
        <circle cx={px(q[2])[0]} cy={px(q[2])[1]} r={4} fill="none" stroke={C.amber} />
        <circle cx={px(q[5])[0]} cy={px(q[5])[1]} r={4} fill="none" stroke={C.amber} />
        <circle cx={hit[0]} cy={hit[1]} r={5} fill={C.pink} />
        <g transform="translate(350 28)">
          <text x={0} y={-10} fontSize={13} fill="#e2e8f0">search boxes</text>
          {r.dropped.map((b, i) => (
            <rect key={`d${i}`} x={b[0] * S} y={(1 - b[3]) * S} width={(b[1] - b[0]) * S} height={(b[3] - b[2]) * S} fill="rgba(148,163,184,0.08)" stroke="rgba(148,163,184,0.35)" strokeWidth={0.6} />
          ))}
          {r.boxes.map((b, i) => (
            <rect key={`k${i}`} x={b[0] * S} y={(1 - b[3]) * S} width={(b[1] - b[0]) * S} height={(b[3] - b[2]) * S} fill="rgba(34,211,238,0.45)" stroke={C.cyan} strokeWidth={0.8} />
          ))}
          <circle cx={t * S} cy={(1 - s) * S} r={3} fill={C.pink} />
          <rect width={S} height={S} fill="none" stroke="#94a3b8" />
          <text x={S / 2} y={S + 20} fontSize={12} fill="#cbd5e1" textAnchor="middle">time t (0 to 1)</text>
          <text x={-12} y={S / 2} fontSize={12} fill="#cbd5e1" textAnchor="middle" transform={`rotate(-90 -12 ${S / 2})`}>position s (0 to 1)</text>
        </g>
      </svg>
      <Controls>
        <Slider label="contact time" value={t} min={0} max={1} step={0.125} onChange={setT} />
        <Slider label="contact position" value={s} min={0} max={1} step={0.125} onChange={setS} />
        <Slider label="depth" value={depth} min={0} max={14} step={1} onChange={setDepth} />
      </Controls>
      <Readout>
        {r.boxes.length} boxes kept after {r.tests} tests. Contact time is between {last[0].toFixed(4)} and {last[1].toFixed(4)}.
      </Readout>
    </Panel>
  )
}
