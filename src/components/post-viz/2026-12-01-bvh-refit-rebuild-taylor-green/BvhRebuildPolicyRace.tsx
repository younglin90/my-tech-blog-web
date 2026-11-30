'use client'

import { useEffect, useRef, useState } from 'react'

const W = 680
const H = 430
const DT = 0.02
const STEPS = 150
const COLORS = { refit: '#f87171', rebuild: '#60a5fa', adaptive: '#a3e635' }
type Pol = keyof typeof COLORS
const POLS: Pol[] = ['refit', 'rebuild', 'adaptive']

type Node = { b: number[]; l: number; r: number; items: number[] | null }
type Cfg = { N: number; R: number; leaf: number }
type Run = { P: Float64Array; nodes: Node[]; a0: number; tests: number; hits: number; total: number; builds: number; work: number; hist: number[] }

function rng(seed: number) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function vel(x: number, y: number): [number, number] {
  return [Math.sin(Math.PI * x) * Math.cos(Math.PI * y), -Math.cos(Math.PI * x) * Math.sin(Math.PI * y)]
}

function advect(P: Float64Array) {
  for (let i = 0; i < P.length; i += 2) {
    const x = P[i], y = P[i + 1]
    const [u, v] = vel(x, y)
    const [u2, v2] = vel(x + 0.5 * DT * u, y + 0.5 * DT * v)
    P[i] = x + DT * u2
    P[i + 1] = y + DT * v2
  }
}

function boxOf(P: Float64Array, ids: number[], R: number) {
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9
  for (const i of ids) {
    const x = P[2 * i], y = P[2 * i + 1]
    if (x < x0) x0 = x
    if (y < y0) y0 = y
    if (x > x1) x1 = x
    if (y > y1) y1 = y
  }
  return [x0 - R, y0 - R, x1 + R, y1 + R]
}

// top-down median split on the longest axis; returns nodes and build work (sum of sorted sizes)
function buildBvh(P: Float64Array, c: Cfg) {
  const nodes: Node[] = []
  let work = 0
  const rec = (ids: number[]): number => {
    const k = nodes.length
    nodes.push(null as unknown as Node)
    work += ids.length
    const b = boxOf(P, ids, c.R)
    if (ids.length <= c.leaf) {
      nodes[k] = { b, l: -1, r: -1, items: ids }
      return k
    }
    const ax = b[2] - b[0] >= b[3] - b[1] ? 0 : 1
    const s = [...ids].sort((i, j) => P[2 * i + ax] - P[2 * j + ax])
    const m = s.length >> 1
    const l = rec(s.slice(0, m))
    const r = rec(s.slice(m))
    nodes[k] = { b, l, r, items: null }
    return k
  }
  rec(Array.from({ length: c.N }, (_, i) => i))
  return { nodes, work }
}

function refit(nodes: Node[], P: Float64Array, R: number) {
  for (let k = nodes.length - 1; k >= 0; k--) {
    const n = nodes[k]
    if (n.items) n.b = boxOf(P, n.items, R)
    else {
      const a = nodes[n.l].b, c = nodes[n.r].b
      n.b = [Math.min(a[0], c[0]), Math.min(a[1], c[1]), Math.max(a[2], c[2]), Math.max(a[3], c[3])]
    }
  }
}

const area = (b: number[]) => (b[2] - b[0]) * (b[3] - b[1])
const areaSum = (nodes: Node[]) => nodes.reduce((s, n) => s + area(n.b), 0)

function selfQuery(nodes: Node[], P: Float64Array, R: number) {
  let tests = 0, hits = 0
  const st: number[] = [0, 0]
  const r2 = 4 * R * R
  while (st.length) {
    const j = st.pop()!, i = st.pop()!
    const A = nodes[i], B = nodes[j]
    if (i !== j) {
      tests++
      const a = A.b, b = B.b
      if (a[0] > b[2] || b[0] > a[2] || a[1] > b[3] || b[1] > a[3]) continue
    }
    if (A.items && B.items) {
      const ia = A.items, ib = B.items
      for (let s = 0; s < ia.length; s++) {
        const list = i === j ? ia.slice(s + 1) : ib
        for (const v of list) {
          const dx = P[2 * ia[s]] - P[2 * v], dy = P[2 * ia[s] + 1] - P[2 * v + 1]
          if (dx * dx + dy * dy < r2) hits++
        }
      }
    } else if (i === j) st.push(A.l, A.l, A.r, A.r, A.l, A.r)
    else if (A.items || (!B.items && area(B.b) > area(A.b))) st.push(i, B.l, i, B.r)
    else st.push(A.l, j, A.r, j)
  }
  return { tests, hits }
}

function makeRun(P0: Float64Array, c: Cfg): Run {
  const P = P0.slice()
  const { nodes, work } = buildBvh(P, c)
  const q = selfQuery(nodes, P, c.R)
  return { P, nodes, a0: areaSum(nodes), tests: q.tests, hits: q.hits, total: q.tests, builds: 1, work, hist: [q.tests] }
}

function stepRun(r: Run, pol: Pol, c: Cfg, thresh: number) {
  advect(r.P)
  if (pol === 'rebuild') {
    const b = buildBvh(r.P, c)
    r.nodes = b.nodes
    r.work += b.work
    r.builds++
  } else {
    refit(r.nodes, r.P, c.R)
    if (pol === 'adaptive' && areaSum(r.nodes) > thresh * r.a0) {
      const b = buildBvh(r.P, c)
      r.nodes = b.nodes
      r.a0 = areaSum(b.nodes)
      r.work += b.work
      r.builds++
    }
  }
  const q = selfQuery(r.nodes, r.P, c.R)
  r.tests = q.tests
  r.hits = q.hits
  r.total += q.tests
  r.hist.push(q.tests)
}

export function BvhRebuildPolicyRace() {
  const cvRef = useRef<HTMLCanvasElement>(null)
  const [N, setN] = useState(300)
  const [leaf, setLeaf] = useState(4)
  const [thresh, setThresh] = useState(2)
  const [Rmm, setRmm] = useState(8)
  const [playing, setPlaying] = useState(false)
  const [, setTick] = useState(0)
  const st = useRef({ s: 0, runs: {} as Record<Pol, Run>, c: { N: 300, R: 0.008, leaf: 4 } as Cfg })
  const cfg = useRef({ thresh, playing })
  cfg.current = { thresh, playing }

  const reset = (n = N, lf = leaf, rr = Rmm) => {
    const c = { N: n, R: rr / 1000, leaf: lf }
    const g = rng(7)
    const P0 = new Float64Array(2 * n)
    for (let i = 0; i < 2 * n; i++) P0[i] = 0.05 + 0.9 * g()
    st.current = { s: 0, c, runs: { refit: makeRun(P0, c), rebuild: makeRun(P0, c), adaptive: makeRun(P0, c) } }
    draw()
    setTick((v) => v + 1)
  }

  const advance = () => {
    const S = st.current
    if (S.s >= STEPS) return
    for (const p of POLS) stepRun(S.runs[p], p, S.c, cfg.current.thresh)
    S.s++
  }

  const draw = () => {
    const cv = cvRef.current
    if (!cv) return
    const g = cv.getContext('2d')!
    const S = st.current
    g.fillStyle = '#0b1220'
    g.fillRect(0, 0, W, H)
    // three domain panels: leaf boxes of each policy
    const sz = 150, gap = 20, ox0 = 20, oy = 26
    g.font = '12px sans-serif'
    POLS.forEach((p, k) => {
      const ox = ox0 + k * (sz + gap)
      const r = S.runs[p]
      g.fillStyle = COLORS[p]
      g.fillText(p === 'refit' ? 'refit only' : p === 'rebuild' ? 'rebuild every step' : `adaptive (area>${cfg.current.thresh.toFixed(1)}x)`, ox, oy - 8)
      g.strokeStyle = '#475569'
      g.strokeRect(ox, oy, sz, sz)
      g.strokeStyle = COLORS[p]
      g.globalAlpha = 0.45
      for (const n of r.nodes) if (n.items) g.strokeRect(ox + n.b[0] * sz, oy + (1 - n.b[3]) * sz, (n.b[2] - n.b[0]) * sz, (n.b[3] - n.b[1]) * sz)
      g.globalAlpha = 1
      g.fillStyle = '#e2e8f0'
      for (let i = 0; i < r.P.length; i += 2) g.fillRect(ox + r.P[i] * sz - 1, oy + (1 - r.P[i + 1]) * sz - 1, 2, 2)
    })
    // readout column
    const rx = 535
    g.font = '12px monospace'
    g.fillStyle = '#94a3b8'
    g.fillText(`step ${S.s}/${STEPS}  t=${(S.s * DT).toFixed(2)}`, rx, 30)
    g.fillText(`brute pairs ${(S.c.N * (S.c.N - 1)) / 2}`, rx, 48)
    const rf = S.runs.refit, rb = S.runs.rebuild
    g.fillStyle = '#fca5a5'
    g.font = 'bold 16px monospace'
    g.fillText(`refit/rebuild`, rx, 78)
    g.fillText(`${(rf.tests / rb.tests).toFixed(2)}x`, rx, 98)
    g.font = '12px monospace'
    g.fillStyle = '#94a3b8'
    g.fillText(`contacts ${rf.hits} / ${rb.hits}`, rx, 120)
    g.fillText(rf.hits === rb.hits ? '(same — refit is exact)' : '(mismatch!)', rx, 136)
    // graph: AABB tests per step
    const gx = 60, gy = 200, gw = 600, gh = 120
    let ymax = 10
    for (const p of POLS) for (const v of S.runs[p].hist) ymax = Math.max(ymax, v)
    ymax *= 1.1
    g.strokeStyle = '#475569'
    g.strokeRect(gx, gy, gw, gh)
    g.fillStyle = '#94a3b8'
    g.fillText('AABB tests per step', gx, gy - 6)
    g.fillText(String(Math.round(ymax)), gx - 50, gy + 10)
    g.fillText('0', gx - 14, gy + gh)
    g.fillText('t = 0', gx, gy + gh + 14)
    g.fillText(`t = ${(STEPS * DT).toFixed(1)}`, gx + gw - 40, gy + gh + 14)
    for (const p of POLS) {
      const h = S.runs[p].hist
      g.strokeStyle = COLORS[p]
      g.lineWidth = 2
      g.beginPath()
      h.forEach((v, i) => {
        const x = gx + (i / STEPS) * gw, y = gy + gh - (v / ymax) * gh
        if (i) g.lineTo(x, y)
        else g.moveTo(x, y)
      })
      g.stroke()
    }
    g.lineWidth = 1
    // totals table
    const ty = 360
    g.fillStyle = '#94a3b8'
    g.fillText('policy        tests now   total tests   builds   build work   tests+build', 20, ty)
    POLS.forEach((p, k) => {
      const r = S.runs[p]
      g.fillStyle = COLORS[p]
      const row = `${p.padEnd(12)}  ${String(r.tests).padStart(9)}   ${String(r.total).padStart(11)}   ${String(r.builds).padStart(6)}   ${String(r.work).padStart(10)}   ${String(r.total + r.work).padStart(11)}`
      g.fillText(row, 20, ty + 20 + k * 18)
    })
  }

  useEffect(() => {
    reset()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    let raf = 0
    let f = 0
    const loop = () => {
      if (cfg.current.playing) {
        advance()
        draw()
        if (++f % 12 === 0) setTick((v) => v + 1)
        if (st.current.s >= STEPS) {
          setPlaying(false)
          setTick((v) => v + 1)
        }
      }
      raf = requestAnimationFrame(loop)
    }
    raf = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(raf)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const done = st.current.s >= STEPS
  return (
    <div style={{ border: '1px solid #334155', borderRadius: 12, padding: 12, margin: '1.5rem 0', background: '#0b1220', color: '#e2e8f0' }}>
      <canvas ref={cvRef} width={W} height={H} style={{ width: '100%', height: 'auto', display: 'block', borderRadius: 8 }} />
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(150px,1fr))', gap: 10, marginTop: 10, fontSize: 14 }}>
        <label>
          Particles N: {N}
          <input type="range" min={100} max={800} step={50} value={N} onChange={(e) => { const v = Number(e.target.value); setN(v); setPlaying(false); reset(v) }} style={{ width: '100%' }} />
        </label>
        <label>
          Leaf size: {leaf}
          <input type="range" min={1} max={16} step={1} value={leaf} onChange={(e) => { const v = Number(e.target.value); setLeaf(v); setPlaying(false); reset(N, v) }} style={{ width: '100%' }} />
        </label>
        <label>
          Radius R: {Rmm} ×10⁻³
          <input type="range" min={2} max={30} step={1} value={Rmm} onChange={(e) => { const v = Number(e.target.value); setRmm(v); setPlaying(false); reset(N, leaf, v) }} style={{ width: '100%' }} />
        </label>
        <label>
          Rebuild threshold: {thresh.toFixed(1)}x
          <input type="range" min={1.1} max={6} step={0.1} value={thresh} onChange={(e) => setThresh(Number(e.target.value))} style={{ width: '100%' }} />
        </label>
      </div>
      <div style={{ display: 'flex', gap: 8, marginTop: 8, flexWrap: 'wrap', alignItems: 'center' }}>
        <button onClick={() => setPlaying((v) => !v)} disabled={done}>{playing ? 'Pause' : 'Play'}</button>
        <button onClick={() => { advance(); draw(); setTick((v) => v + 1) }} disabled={done}>Step</button>
        <button onClick={() => { setPlaying(false); reset() }}>Reset</button>
        <span style={{ fontSize: 13, color: done ? '#a3e635' : '#94a3b8' }}>{done ? 'finished t = 3.0' : playing ? 'advecting…' : 'paused'}</span>
      </div>
    </div>
  )
}
