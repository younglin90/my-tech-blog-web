'use client'

import { useEffect, useRef, useState } from 'react'

const W = 680
const H = 460
const SCH = [
  { name: 'LSQ (no limiter)', col: '#a78bfa', eps: -1 },
  { name: 'CWENOZ eps=1e-12', col: '#4ade80', eps: 0 },
  { name: 'CWENOZ eps=h^2', col: '#f87171', eps: 1 },
]

type Cfg = { N: number; r: number; cfl: number }
type Ops = { h: Float64Array; xc: Float64Array; G: Float64Array; BL: Float64Array; BR: Float64Array }
type Sim = { ops: Ops; u0: Float64Array; u: Float64Array[]; t: number; steps: number; dt0: number; hist: number[][]; tv0: number }

function rng(seed: number) {
  let a = seed >>> 0
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
}

function buildOps(c: Cfg): Ops {
  const { N, r } = c
  const rand = rng(7)
  const h = new Float64Array(N)
  let sum = 0
  for (let i = 0; i < N; i++) { h[i] = 1 + r * (rand() - 0.5); sum += h[i] }
  const xc = new Float64Array(N)
  let x = 0
  for (let i = 0; i < N; i++) { h[i] /= sum; xc[i] = x + h[i] / 2; x += h[i] }
  const mom = (i: number, off: number, k: number) => {
    const jr = i + off, j = ((jr % N) + N) % N, wrap = Math.floor(jr / N)
    const d = xc[j] + wrap - xc[i]
    const a = (d - h[j] / 2) / h[i], b = (d + h[j] / 2) / h[i]
    return (b ** (k + 1) - a ** (k + 1)) / ((k + 1) * (b - a))
  }
  const G = new Float64Array(N * 8), BL = new Float64Array(N), BR = new Float64Array(N)
  const offs = [-2, -1, 1, 2]
  for (let i = 0; i < N; i++) {
    const A = offs.map((o) => [mom(i, o, 1), mom(i, o, 2) - 1 / 12])
    let s11 = 0, s12 = 0, s22 = 0
    for (const [p, q] of A) { s11 += p * p; s12 += p * q; s22 += q * q }
    const det = s11 * s22 - s12 * s12
    for (let k = 0; k < 4; k++) {
      const [p, q] = A[k]
      G[8 * i + k] = (s22 * p - s12 * q) / det
      G[8 * i + 4 + k] = (s11 * q - s12 * p) / det
    }
    BL[i] = 1 / mom(i, -1, 1); BR[i] = 1 / mom(i, 1, 1)
  }
  return { h, xc, G, BL, BR }
}

function faces(u: Float64Array, o: Ops, mode: number, out: Float64Array) {
  const N = u.length
  for (let i = 0; i < N; i++) {
    const ui = u[i]
    const nb = [u[(i - 2 + N) % N] - ui, u[(i - 1 + N) % N] - ui, u[(i + 1) % N] - ui, u[(i + 2) % N] - ui]
    let a1 = 0, a2 = 0
    for (let k = 0; k < 4; k++) { a1 += o.G[8 * i + k] * nb[k]; a2 += o.G[8 * i + 4 + k] * nb[k] }
    const q2 = 0.25 - 1 / 12
    if (mode < 0) { out[i] = ui + 0.5 * a1 + q2 * a2; continue }
    const bl = o.BL[i] * nb[1], br = o.BR[i] * nb[2]
    const o1 = (a1 - 0.25 * bl - 0.25 * br) / 0.5, o2 = a2 / 0.5
    const b0 = o1 * o1 + (13 / 3) * o2 * o2, bL = bl * bl, bR = br * br
    const tau = 0.5 * (Math.abs(b0 - bL) + Math.abs(b0 - bR))
    const e = mode === 0 ? 1e-12 : o.h[i] * o.h[i]
    const al0 = 0.5 * (1 + tau / (b0 + e)), alL = 0.25 * (1 + tau / (bL + e)), alR = 0.25 * (1 + tau / (bR + e))
    out[i] = ui + (al0 * (0.5 * o1 + q2 * o2) + alL * 0.5 * bl + alR * 0.5 * br) / (al0 + alL + alR)
  }
}

function rhs(v: Float64Array, o: Ops, mode: number, f: Float64Array, out: Float64Array) {
  faces(v, o, mode, f)
  const N = v.length
  for (let i = 0; i < N; i++) out[i] = -(f[i] - f[(i - 1 + N) % N]) / o.h[i]
}

function tvOf(u: Float64Array) {
  let s = 0
  for (let i = 0; i < u.length; i++) s += Math.abs(u[i] - u[(i - 1 + u.length) % u.length])
  return s
}

function init(c: Cfg): Sim {
  const ops = buildOps(c)
  const N = c.N
  const u0 = new Float64Array(N)
  const gx = [-0.9602898565, -0.7966664774, -0.5255324099, -0.1834346425, 0.1834346425, 0.5255324099, 0.7966664774, 0.9602898565]
  const gw = [0.1012285363, 0.2223810345, 0.3137066459, 0.3626837834, 0.3626837834, 0.3137066459, 0.2223810345, 0.1012285363]
  const f = (x: number) => (x > 0.2 && x < 0.5 ? 1 : 0) + Math.exp(-300 * (x - 0.75) ** 2)
  for (let i = 0; i < N; i++) {
    let s = 0
    for (let k = 0; k < 8; k++) s += gw[k] * f(ops.xc[i] + 0.5 * ops.h[i] * gx[k])
    u0[i] = s / 2
  }
  let hmin = 1
  for (let i = 0; i < N; i++) hmin = Math.min(hmin, ops.h[i])
  return { ops, u0, u: SCH.map(() => u0.slice()), t: 0, steps: 0, dt0: c.cfl * hmin, hist: SCH.map(() => [tvOf(u0)]), tv0: tvOf(u0) }
}

function rk3(sim: Sim) {
  if (sim.t >= 1 - 1e-12) return
  const dt = Math.min(sim.dt0, 1 - sim.t)
  const N = sim.u0.length
  const f = new Float64Array(N), k = new Float64Array(N), u1 = new Float64Array(N), u2 = new Float64Array(N)
  SCH.forEach((s, m) => {
    const u = sim.u[m]
    rhs(u, sim.ops, s.eps, f, k)
    for (let i = 0; i < N; i++) u1[i] = u[i] + dt * k[i]
    rhs(u1, sim.ops, s.eps, f, k)
    for (let i = 0; i < N; i++) u2[i] = 0.75 * u[i] + 0.25 * (u1[i] + dt * k[i])
    rhs(u2, sim.ops, s.eps, f, k)
    for (let i = 0; i < N; i++) u[i] = u[i] / 3 + (2 / 3) * (u2[i] + dt * k[i])
    sim.hist[m].push(tvOf(u))
  })
  sim.t += dt; sim.steps++
}

function stats(sim: Sim, m: number) {
  const u = sim.u[m]
  let mx = -9, mn = 9, peak = -9
  for (let i = 0; i < u.length; i++) {
    mx = Math.max(mx, u[i]); mn = Math.min(mn, u[i])
    const xs = (((sim.ops.xc[i] - sim.t) % 1) + 1) % 1
    if (xs > 0.6) peak = Math.max(peak, u[i])
  }
  return { mx, mn, tv: tvOf(u), peak }
}

export function CwenoSquareWaveRace() {
  const cvRef = useRef<HTMLCanvasElement>(null)
  const [N, setN] = useState(100)
  const [r, setR] = useState(0.5)
  const [cfl, setCfl] = useState(0.4)
  const [speed, setSpeed] = useState(2)
  const [playing, setPlaying] = useState(false)
  const [, setTick] = useState(0)
  const cfg = useRef<Cfg>({ N, r, cfl })
  const sim = useRef<Sim>(init(cfg.current))
  const ctl = useRef({ playing: false, speed: 2 })
  useEffect(() => { ctl.current = { playing, speed } }, [playing, speed])

  const reset = (p: Partial<Cfg> = {}) => { cfg.current = { ...cfg.current, ...p }; sim.current = init(cfg.current); draw(); setTick((v) => v + 1) }

  const draw = () => {
    const cv = cvRef.current
    if (!cv) return
    const g = cv.getContext('2d')
    if (!g) return
    const S = sim.current
    const L = 46, R = W - 16, T = 18, B = 270
    const X = (x: number) => L + x * (R - L)
    const Y = (y: number) => B - ((y + 0.15) / 1.35) * (B - T)
    g.fillStyle = '#0b1220'; g.fillRect(0, 0, W, H)
    g.strokeStyle = '#334155'; g.lineWidth = 1; g.font = '11px sans-serif'
    for (const yv of [0, 0.5, 1]) {
      g.beginPath(); g.moveTo(L, Y(yv)); g.lineTo(R, Y(yv)); g.stroke()
      g.fillStyle = '#64748b'; g.fillText(yv.toFixed(1), L - 26, Y(yv) + 4)
    }
    g.fillText('x', R - 8, B + 14)
    // exact (shifted initial average)
    const N = S.u0.length
    const pts = (u: Float64Array, shift: number) => {
      const arr: [number, number][] = []
      for (let i = 0; i < N; i++) arr.push([(((S.ops.xc[i] + shift) % 1) + 1) % 1, u[i]])
      return arr.sort((p, q) => p[0] - q[0])
    }
    g.strokeStyle = '#475569'; g.lineWidth = 2; g.beginPath()
    pts(S.u0, S.t).forEach(([x, y], k) => (k ? g.lineTo(X(x), Y(y)) : g.moveTo(X(x), Y(y)))); g.stroke()
    SCH.forEach((s, m) => {
      g.strokeStyle = s.col; g.lineWidth = 1.6; g.beginPath()
      pts(S.u[m], 0).forEach(([x, y], k) => (k ? g.lineTo(X(x), Y(Math.max(-0.15, Math.min(1.2, y)))) : g.moveTo(X(x), Y(y))))
      g.stroke()
    })
    // cell ticks
    g.strokeStyle = '#1e293b'
    for (let i = 0; i < N; i++) { const xf = S.ops.xc[i] - S.ops.h[i] / 2; g.beginPath(); g.moveTo(X(xf), B); g.lineTo(X(xf), B + 5); g.stroke() }
    // TV history
    const T2 = 300, B2 = 380, R2 = 330
    g.fillStyle = '#94a3b8'; g.fillText('total variation vs t', L, T2 - 6)
    g.strokeStyle = '#334155'; g.strokeRect(L, T2, R2 - L, B2 - T2)
    const tvMax = S.tv0 * 1.12, tvMin = S.tv0 * 0.82
    const YT = (v: number) => B2 - ((v - tvMin) / (tvMax - tvMin)) * (B2 - T2)
    g.strokeStyle = '#64748b'; g.setLineDash([3, 3]); g.beginPath(); g.moveTo(L, YT(S.tv0)); g.lineTo(R2, YT(S.tv0)); g.stroke(); g.setLineDash([])
    g.fillStyle = '#64748b'; g.fillText(`TV0 ${S.tv0.toFixed(2)}`, L + 4, YT(S.tv0) - 4)
    const nTot = Math.ceil(1 / S.dt0)
    SCH.forEach((s, m) => {
      g.strokeStyle = s.col; g.lineWidth = 1.5; g.beginPath()
      S.hist[m].forEach((v, k) => { const x = L + (k / nTot) * (R2 - L); const y = YT(Math.max(tvMin, Math.min(tvMax, v))); k ? g.lineTo(x, y) : g.moveTo(x, y) })
      g.stroke()
    })
    // readouts
    const px = 350
    g.font = '12px monospace'
    g.fillStyle = '#e2e8f0'; g.fillText(`t = ${S.t.toFixed(3)}   step ${S.steps}`, px, T2 + 2)
    g.fillStyle = '#94a3b8'; g.fillText('scheme          max     min      TV   peak', px, T2 + 22)
    SCH.forEach((s, m) => {
      const st = stats(S, m)
      g.fillStyle = s.col
      const lab = ['LSQ', 'eps=1e-12', 'eps=h^2'][m].padEnd(10)
      g.fillText(`${lab} ${st.mx.toFixed(4)} ${st.mn >= 0 ? '+' : ''}${st.mn.toFixed(4)} ${st.tv.toFixed(3)} ${st.peak.toFixed(3)}`, px, T2 + 42 + m * 18)
    })
    g.font = '11px sans-serif'
    SCH.forEach((s, m) => { g.fillStyle = s.col; g.fillRect(L + m * 190, B2 + 34, 12, 4); g.fillStyle = '#cbd5e1'; g.fillText(s.name, L + 18 + m * 190, B2 + 39) })
    g.fillStyle = '#475569'; g.fillRect(L, B2 + 56, 12, 4); g.fillStyle = '#cbd5e1'; g.fillText('exact (cell averages)', L + 18, B2 + 61)
  }

  useEffect(() => {
    let raf = 0, f = 0
    const loop = () => {
      if (ctl.current.playing) {
        for (let k = 0; k < ctl.current.speed; k++) rk3(sim.current)
        draw()
        if (++f % 12 === 0) setTick((v) => v + 1)
        if (sim.current.t >= 1 - 1e-12) { setPlaying(false); setTick((v) => v + 1) }
      }
      raf = requestAnimationFrame(loop)
    }
    draw()
    raf = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(raf)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return (
    <div style={{ border: '1px solid #334155', borderRadius: 12, padding: 12, margin: '1.5rem 0', background: '#0b1220', color: '#e2e8f0' }}>
      <canvas ref={cvRef} width={W} height={H} style={{ width: '100%', height: 'auto', display: 'block', borderRadius: 8 }} />
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(150px,1fr))', gap: 10, marginTop: 10, fontSize: 14 }}>
        <label>
          Cells N: {N}
          <input type="range" min={40} max={200} step={10} value={N} onChange={(e) => { const v = Number(e.target.value); setN(v); setPlaying(false); reset({ N: v }) }} style={{ width: '100%' }} />
        </label>
        <label>
          Grid jitter r: {r.toFixed(2)}
          <input type="range" min={0} max={0.9} step={0.1} value={r} onChange={(e) => { const v = Number(e.target.value); setR(v); setPlaying(false); reset({ r: v }) }} style={{ width: '100%' }} />
        </label>
        <label>
          CFL: {cfl.toFixed(2)}
          <input type="range" min={0.1} max={0.8} step={0.05} value={cfl} onChange={(e) => { const v = Number(e.target.value); setCfl(v); setPlaying(false); reset({ cfl: v }) }} style={{ width: '100%' }} />
        </label>
        <label>
          Steps / frame: {speed}
          <input type="range" min={1} max={10} step={1} value={speed} onChange={(e) => setSpeed(Number(e.target.value))} style={{ width: '100%' }} />
        </label>
      </div>
      <div style={{ display: 'flex', gap: 8, marginTop: 8, flexWrap: 'wrap', alignItems: 'center' }}>
        <button onClick={() => setPlaying((v) => !v)}>{playing ? 'Pause' : 'Play'}</button>
        <button onClick={() => { rk3(sim.current); draw(); setTick((v) => v + 1) }}>Step</button>
        <button onClick={() => { setPlaying(false); reset() }}>Reset</button>
        <span style={{ fontSize: 13, color: '#94a3b8' }}>one period T = 1 · default N = 100, r = 0.5 should give max ≈ 1.059 / 1.000 / 1.020</span>
      </div>
    </div>
  )
}
