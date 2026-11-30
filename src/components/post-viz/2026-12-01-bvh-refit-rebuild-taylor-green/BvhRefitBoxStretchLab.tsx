'use client'

import { useEffect, useRef, useState } from 'react'

const W = 640
const H = 400
const N = 300
const R = 0.008
const LEAF = 4
const DT = 0.02

type Node = { b: number[]; l: number; r: number; items: number[] | null; d: number }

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

function initial() {
  const r = rng(7)
  const P = new Float64Array(2 * N)
  for (let i = 0; i < 2 * N; i++) P[i] = 0.05 + 0.9 * r()
  return P
}

function vel(x: number, y: number): [number, number] {
  return [Math.sin(Math.PI * x) * Math.cos(Math.PI * y), -Math.cos(Math.PI * x) * Math.sin(Math.PI * y)]
}

function advect(P: Float64Array) {
  for (let i = 0; i < N; i++) {
    const x = P[2 * i], y = P[2 * i + 1]
    const [u, v] = vel(x, y)
    const [u2, v2] = vel(x + 0.5 * DT * u, y + 0.5 * DT * v)
    P[2 * i] = x + DT * u2
    P[2 * i + 1] = y + DT * v2
  }
}

function boxOf(P: Float64Array, ids: number[]) {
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

function build(P: Float64Array): Node[] {
  const nodes: Node[] = []
  const rec = (ids: number[], d: number): number => {
    const k = nodes.length
    nodes.push(null as unknown as Node)
    const b = boxOf(P, ids)
    if (ids.length <= LEAF) {
      nodes[k] = { b, l: -1, r: -1, items: ids, d }
      return k
    }
    const ax = b[2] - b[0] >= b[3] - b[1] ? 0 : 1
    const s = [...ids].sort((i, j) => P[2 * i + ax] - P[2 * j + ax])
    const m = s.length >> 1
    const l = rec(s.slice(0, m), d + 1)
    const r = rec(s.slice(m), d + 1)
    nodes[k] = { b, l, r, items: null, d }
    return k
  }
  rec(Array.from({ length: N }, (_, i) => i), 0)
  return nodes
}

function refit(nodes: Node[], P: Float64Array) {
  for (let k = nodes.length - 1; k >= 0; k--) {
    const n = nodes[k]
    if (n.items) n.b = boxOf(P, n.items)
    else {
      const a = nodes[n.l].b, c = nodes[n.r].b
      n.b = [Math.min(a[0], c[0]), Math.min(a[1], c[1]), Math.max(a[2], c[2]), Math.max(a[3], c[3])]
    }
  }
}

const area = (b: number[]) => (b[2] - b[0]) * (b[3] - b[1])
const areaSum = (nodes: Node[]) => nodes.reduce((s, n) => s + area(n.b), 0)
const overlap = (a: number[], b: number[]) => !(a[0] > b[2] || b[0] > a[2] || a[1] > b[3] || b[1] > a[3])

function selfQuery(nodes: Node[]) {
  let tests = 0
  const st: number[] = [0, 0]
  while (st.length) {
    const j = st.pop()!, i = st.pop()!
    const A = nodes[i], B = nodes[j]
    if (i !== j) {
      tests++
      if (!overlap(A.b, B.b)) continue
    }
    const la = !!A.items, lb = !!B.items
    if (la && lb) continue
    if (i === j) st.push(A.l, A.l, A.r, A.r, A.l, A.r)
    else if (la || (!lb && area(B.b) > area(A.b))) st.push(i, B.l, i, B.r)
    else st.push(A.l, j, A.r, j)
  }
  return tests
}

// level boxes: nodes at depth d (or leaves above it)
function levelBoxes(nodes: Node[], d: number) {
  return nodes.filter((n) => n.d === d || (n.items && n.d < d))
}

function hue(k: number) {
  return `hsl(${(k * 137.5) % 360},70%,62%)`
}

export function BvhRefitBoxStretchLab() {
  const cvRef = useRef<HTMLCanvasElement>(null)
  const [mode, setMode] = useState<'refit' | 'rebuild'>('refit')
  const [depth, setDepth] = useState(4)
  const [speed, setSpeed] = useState(1)
  const [playing, setPlaying] = useState(false)
  const [, setTick] = useState(0)
  const sim = useRef({ P: initial(), nodes: [] as Node[], a0: 1, t: 0, tests0: 0, tests: 0, ov: 0, ratio: 1 })
  const cfg = useRef({ mode, depth, speed, playing })
  cfg.current = { mode, depth, speed, playing }

  const rebuildNow = () => {
    const s = sim.current
    s.nodes = build(s.P)
    s.a0 = areaSum(s.nodes)
  }
  const reset = () => {
    const s = sim.current
    s.P = initial()
    s.t = 0
    rebuildNow()
    s.tests0 = selfQuery(s.nodes)
    measure()
    draw()
    setTick((v) => v + 1)
  }
  const measure = () => {
    const s = sim.current
    s.tests = selfQuery(s.nodes)
    s.ratio = areaSum(s.nodes) / s.a0
    const L = levelBoxes(s.nodes, cfg.current.depth)
    let c = 0
    for (let a = 0; a < L.length; a++) for (let b = a + 1; b < L.length; b++) if (overlap(L[a].b, L[b].b)) c++
    s.ov = c
  }
  const advance = () => {
    const s = sim.current
    advect(s.P)
    s.t += DT
    if (cfg.current.mode === 'rebuild') s.nodes = build(s.P)
    else refit(s.nodes, s.P)
  }

  const draw = () => {
    const cv = cvRef.current
    if (!cv) return
    const g = cv.getContext('2d')!
    const s = sim.current
    g.fillStyle = '#0b1220'
    g.fillRect(0, 0, W, H)
    const S = 370, ox = 15, oy = 15
    const X = (x: number) => ox + x * S
    const Y = (y: number) => oy + (1 - y) * S
    // vortex arrows
    g.strokeStyle = '#1e293b'
    for (let i = 1; i < 10; i++) for (let j = 1; j < 10; j++) {
      const x = i / 10, y = j / 10
      const [u, v] = vel(x, y)
      g.beginPath()
      g.moveTo(X(x), Y(y))
      g.lineTo(X(x + 0.04 * u), Y(y + 0.04 * v))
      g.stroke()
    }
    g.strokeStyle = '#475569'
    g.strokeRect(X(0), Y(1), S, S)
    // level boxes
    const L = levelBoxes(s.nodes, cfg.current.depth)
    L.forEach((n, k) => {
      const c = hue(k)
      g.strokeStyle = c
      g.globalAlpha = 0.9
      g.lineWidth = 1.2
      g.strokeRect(X(n.b[0]), Y(n.b[3]), (n.b[2] - n.b[0]) * S, (n.b[3] - n.b[1]) * S)
      g.globalAlpha = 0.08
      g.fillStyle = c
      g.fillRect(X(n.b[0]), Y(n.b[3]), (n.b[2] - n.b[0]) * S, (n.b[3] - n.b[1]) * S)
      g.globalAlpha = 1
      // particles of this subtree
      const st = [s.nodes.indexOf(n)]
      g.fillStyle = c
      while (st.length) {
        const m = s.nodes[st.pop()!]
        if (m.items) for (const i of m.items) {
          g.beginPath()
          g.arc(X(s.P[2 * i]), Y(s.P[2 * i + 1]), 2.2, 0, 7)
          g.fill()
        }
        else st.push(m.l, m.r)
      }
    })
    g.lineWidth = 1
    // side panel
    const px = 410
    g.fillStyle = '#e2e8f0'
    g.font = '15px sans-serif'
    g.fillText(cfg.current.mode === 'refit' ? 'Tree built once at t=0, boxes refit' : 'Tree rebuilt every step', px, 34)
    g.font = '13px monospace'
    const rows: [string, string, string][] = [
      ['t', s.t.toFixed(2), '#e2e8f0'],
      [`boxes at depth ${cfg.current.depth}`, String(L.length), '#e2e8f0'],
      ['overlapping box pairs', String(s.ov), s.ov > 10 ? '#fca5a5' : '#a3e635'],
      ['sum of box areas / t=0', s.ratio.toFixed(2), s.ratio > 2 ? '#fca5a5' : '#a3e635'],
      ['AABB tests (self query)', String(s.tests), '#e2e8f0'],
      ['vs. t=0', `${(s.tests / s.tests0).toFixed(2)}x`, s.tests / s.tests0 > 2 ? '#fca5a5' : '#a3e635'],
    ]
    rows.forEach(([k, v, c], i) => {
      g.fillStyle = '#94a3b8'
      g.fillText(k, px, 70 + i * 40)
      g.fillStyle = c
      g.font = 'bold 18px monospace'
      g.fillText(v, px, 90 + i * 40)
      g.font = '13px monospace'
    })
    g.fillStyle = '#64748b'
    g.font = '12px sans-serif'
    g.fillText('same color = same subtree; overlap = wasted tests', px, 330)
    g.fillText('Taylor–Green cell u=sinπx cosπy, v=−cosπx sinπy', px, 350)
  }

  useEffect(() => {
    reset()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    measure()
    draw()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [depth, mode])

  useEffect(() => {
    let raf = 0
    let f = 0
    const loop = () => {
      if (cfg.current.playing) {
        for (let k = 0; k < cfg.current.speed; k++) advance()
        measure()
        draw()
        if (++f % 12 === 0) setTick((v) => v + 1)
        if (sim.current.t > 6) setPlaying(false)
      }
      raf = requestAnimationFrame(loop)
    }
    raf = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(raf)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return (
    <div style={{ border: '1px solid #334155', borderRadius: 12, padding: 12, margin: '1.5rem 0', background: '#0b1220', color: '#e2e8f0' }}>
      <canvas ref={cvRef} width={W} height={H} style={{ width: '100%', height: 'auto', display: 'block', borderRadius: 8 }} />
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(180px,1fr))', gap: 10, marginTop: 10, fontSize: 14 }}>
        <label>
          Box depth shown: {depth}
          <input type="range" min={1} max={7} step={1} value={depth} onChange={(e) => setDepth(Number(e.target.value))} style={{ width: '100%' }} />
        </label>
        <label>
          Steps per frame: {speed}
          <input type="range" min={1} max={5} step={1} value={speed} onChange={(e) => setSpeed(Number(e.target.value))} style={{ width: '100%' }} />
        </label>
        <label style={{ alignSelf: 'center' }}>
          <input type="checkbox" checked={mode === 'rebuild'} onChange={(e) => setMode(e.target.checked ? 'rebuild' : 'refit')} /> Rebuild tree every step
        </label>
      </div>
      <div style={{ display: 'flex', gap: 8, marginTop: 8, flexWrap: 'wrap' }}>
        <button onClick={() => setPlaying((v) => !v)}>{playing ? 'Pause' : 'Play'}</button>
        <button onClick={() => { rebuildNow(); measure(); draw(); setTick((v) => v + 1) }}>Rebuild now</button>
        <button onClick={() => { setPlaying(false); reset() }}>Reset</button>
      </div>
    </div>
  )
}
