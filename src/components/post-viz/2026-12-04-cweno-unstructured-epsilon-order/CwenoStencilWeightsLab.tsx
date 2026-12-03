'use client'

import { useEffect, useRef, useState } from 'react'

const W = 680
const H = 400
const JIT = [0.62, -0.84, 0, 0.36, -0.54] // fixed jitter pattern for the 5 stencil cells
const COL = { avg: '#94a3b8', c: '#a78bfa', l: '#f59e0b', r: '#22d3ee', rec: '#f87171', ok: '#4ade80' }

type Cfg = { r: number; smooth: boolean; N: number; epsH2: boolean }

function stencil(r: number) {
  // cell widths in units of the center cell, center cell spans [-1/2, 1/2]
  const w = JIT.map((j, k) => (k === 2 ? 1 : 1 + 0.5 * r * j))
  const a = [0, 0, -0.5, 0.5, 0]
  const b = [0, 0, 0.5, 0, 0]
  a[1] = -0.5 - w[1]; b[1] = -0.5
  a[0] = a[1] - w[0]; b[0] = a[1]
  a[3] = 0.5; b[3] = 0.5 + w[3]
  a[4] = b[3]; b[4] = b[3] + w[4]
  return { a, b }
}

const mom = (a: number, b: number, k: number) => (b ** (k + 1) - a ** (k + 1)) / ((k + 1) * (b - a))

function averages(a: number[], b: number[], c: Cfg, s: number) {
  if (!c.smooth) return a.map((ai, j) => Math.min(1, Math.max(0, (s - ai) / (b[j] - ai))))
  const k = (2 * Math.PI) / c.N // one cell = 1/N of a wavelength
  return a.map((ai, j) => 0.5 + (0.5 * (Math.cos(k * ai + s) - Math.cos(k * b[j] + s))) / (k * (b[j] - ai)))
}

function reconstruct(c: Cfg, s: number) {
  const { a, b } = stencil(c.r)
  const u = averages(a, b, c, s)
  const nbIdx = [0, 1, 3, 4]
  // constrained least squares: p = u0 + a1 xi + a2 (xi^2 - 1/12)
  let s11 = 0, s12 = 0, s22 = 0, r1 = 0, r2 = 0
  for (const j of nbIdx) {
    const p1 = mom(a[j], b[j], 1), p2 = mom(a[j], b[j], 2) - 1 / 12, du = u[j] - u[2]
    s11 += p1 * p1; s12 += p1 * p2; s22 += p2 * p2; r1 += p1 * du; r2 += p2 * du
  }
  const det = s11 * s22 - s12 * s12
  const a1 = (s22 * r1 - s12 * r2) / det, a2 = (s11 * r2 - s12 * r1) / det
  const bl = (u[1] - u[2]) / mom(a[1], b[1], 1)
  const br = (u[3] - u[2]) / mom(a[3], b[3], 1)
  const o1 = (a1 - 0.25 * bl - 0.25 * br) / 0.5, o2 = a2 / 0.5
  const b0 = o1 * o1 + (13 / 3) * o2 * o2, bL = bl * bl, bR = br * br
  const tau = 0.5 * (Math.abs(b0 - bL) + Math.abs(b0 - bR))
  const eps = c.epsH2 ? 1 / (c.N * c.N) : 1e-12
  const al = [0.5 * (1 + tau / (b0 + eps)), 0.25 * (1 + tau / (bL + eps)), 0.25 * (1 + tau / (bR + eps))]
  const S = al[0] + al[1] + al[2]
  const w = al.map((v) => v / S)
  const pc = (x: number) => u[2] + a1 * x + a2 * (x * x - 1 / 12)
  const pl = (x: number) => u[2] + bl * x
  const pr = (x: number) => u[2] + br * x
  const rec = (x: number) => u[2] + w[0] * (o1 * x + o2 * (x * x - 1 / 12)) + w[1] * bl * x + w[2] * br * x
  return { a, b, u, w, beta: [b0, bL, bR], pc, pl, pr, rec }
}

export function CwenoStencilWeightsLab() {
  const cvRef = useRef<HTMLCanvasElement>(null)
  const [r, setR] = useState(0.6)
  const [smooth, setSmooth] = useState(false)
  const [N, setN] = useState(20)
  const [epsH2, setEpsH2] = useState(false)
  const [playing, setPlaying] = useState(true)
  const [s, setS] = useState(-1.2)
  const [info, setInfo] = useState({ w: [0.5, 0.25, 0.25], face: 0, over: 0 })
  const ctl = useRef({ cfg: { r, smooth, N, epsH2 } as Cfg, s: -1.2, playing: true })

  useEffect(() => { ctl.current.cfg = { r, smooth, N, epsH2 }; ctl.current.playing = playing }, [r, smooth, N, epsH2, playing])

  const draw = () => {
    const cv = cvRef.current
    if (!cv) return
    const g = cv.getContext('2d')
    if (!g) return
    const { cfg } = ctl.current
    const R = reconstruct(cfg, ctl.current.s)
    const L = 50, Rx = 470, T = 24, B = H - 50
    const X = (x: number) => L + ((x + 3.2) / 6.4) * (Rx - L)
    const Y = (y: number) => B - ((y + 0.35) / 1.7) * (B - T)
    g.fillStyle = '#0b1220'; g.fillRect(0, 0, W, H)
    g.strokeStyle = '#334155'; g.lineWidth = 1
    for (const yv of [0, 0.5, 1]) { g.beginPath(); g.moveTo(L, Y(yv)); g.lineTo(Rx, Y(yv)); g.stroke() }
    g.fillStyle = '#64748b'; g.font = '11px sans-serif'
    for (const yv of [0, 0.5, 1]) g.fillText(yv.toFixed(1), L - 26, Y(yv) + 4)
    g.fillText('xi = (x - x_i) / h_i', Rx - 110, B + 32)
    // cell averages
    const lo = Math.min(...R.u.filter((_, j) => j >= 1 && j <= 3)), hi = Math.max(...R.u.filter((_, j) => j >= 1 && j <= 3))
    for (let j = 0; j < 5; j++) {
      g.fillStyle = j === 2 ? 'rgba(248,113,113,0.13)' : 'rgba(148,163,184,0.12)'
      g.fillRect(X(R.a[j]), Y(R.u[j]), X(R.b[j]) - X(R.a[j]), Y(-0.35) - Y(R.u[j]))
      g.strokeStyle = COL.avg; g.lineWidth = 2
      g.beginPath(); g.moveTo(X(R.a[j]), Y(R.u[j])); g.lineTo(X(R.b[j]), Y(R.u[j])); g.stroke()
      g.strokeStyle = '#1e293b'; g.lineWidth = 1
      g.beginPath(); g.moveTo(X(R.a[j]), T); g.lineTo(X(R.a[j]), B); g.stroke()
      g.fillStyle = '#94a3b8'; g.fillText(j === 2 ? 'i' : `i${j - 2 > 0 ? '+' : ''}${j - 2}`, (X(R.a[j]) + X(R.b[j])) / 2 - 8, B + 16)
    }
    const curve = (f: (x: number) => number, x0: number, x1: number, col: string, lw: number, dash: number[]) => {
      g.strokeStyle = col; g.lineWidth = lw; g.setLineDash(dash); g.beginPath()
      for (let k = 0; k <= 80; k++) { const x = x0 + ((x1 - x0) * k) / 80; const y = Math.max(-0.35, Math.min(1.35, f(x))); k ? g.lineTo(X(x), Y(y)) : g.moveTo(X(x), Y(y)) }
      g.stroke(); g.setLineDash([])
    }
    curve(R.pc, R.a[0], R.b[4], COL.c, 1.5, [5, 4])
    curve(R.pl, R.a[1], 0.5, COL.l, 1.5, [2, 3])
    curve(R.pr, -0.5, R.b[3], COL.r, 1.5, [2, 3])
    curve(R.rec, -0.5, 0.5, COL.rec, 3.5, [])
    const fv = R.rec(0.5)
    const over = Math.max(0, fv - hi, lo - fv)
    g.fillStyle = over > 1e-3 ? COL.rec : COL.ok
    g.beginPath(); g.arc(X(0.5), Y(fv), 5, 0, 7); g.fill()
    g.fillText(`face value ${fv.toFixed(3)}`, X(0.5) + 8, Y(fv) - 8)
    // weights panel
    const px = 500
    g.fillStyle = '#e2e8f0'; g.font = '13px sans-serif'; g.fillText('nonlinear weights', px, 40)
    const names = ['w0  P_opt (quadratic)', 'wL  left linear', 'wR  right linear']
    const lin = [0.5, 0.25, 0.25], cols = [COL.c, COL.l, COL.r]
    for (let k = 0; k < 3; k++) {
      const y = 62 + k * 62
      g.fillStyle = '#94a3b8'; g.font = '11px sans-serif'; g.fillText(names[k], px, y)
      g.fillStyle = '#1e293b'; g.fillRect(px, y + 6, 160, 14)
      g.fillStyle = cols[k]; g.fillRect(px, y + 6, 160 * R.w[k], 14)
      g.strokeStyle = '#e2e8f0'; g.beginPath(); g.moveTo(px + 160 * lin[k], y + 2); g.lineTo(px + 160 * lin[k], y + 24); g.stroke()
      g.fillStyle = '#e2e8f0'; g.fillText(`${R.w[k].toFixed(3)}   beta ${R.beta[k].toExponential(1)}`, px, y + 36)
    }
    g.fillStyle = '#64748b'; g.fillText('white tick = linear weight d_k', px, 252)
    g.fillStyle = over > 1e-3 ? COL.rec : COL.ok; g.font = '13px sans-serif'
    g.fillText(over > 1e-3 ? `overshoot ${over.toFixed(3)}` : 'face value bounded', px, 280)
    g.font = '11px sans-serif'
    const leg: [string, string][] = [[COL.c, 'P_c  LSQ quadratic (5 cells)'], [COL.l, 'P_L'], [COL.r, 'P_R'], [COL.rec, 'CWENOZ blend in cell i']]
    leg.forEach(([c, t], k) => { g.fillStyle = c; g.fillRect(px, 306 + k * 18, 12, 4); g.fillStyle = '#cbd5e1'; g.fillText(t, px + 18, 311 + k * 18) })
    return { w: R.w, face: fv, over }
  }

  useEffect(() => {
    let raf = 0, f = 0
    const loop = () => {
      const c = ctl.current
      if (c.playing) {
        c.s += c.cfg.smooth ? 0.02 : 0.012
        if (!c.cfg.smooth && c.s > 3.2) c.s = -3.2
        if (c.cfg.smooth && c.s > 2 * Math.PI) c.s -= 2 * Math.PI
      }
      const out = draw()
      if (++f % 12 === 0 && out) { setInfo(out); if (c.playing) setS(c.s) }
      raf = requestAnimationFrame(loop)
    }
    raf = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(raf)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const sMin = smooth ? 0 : -3.2, sMax = smooth ? 6.28 : 3.2
  return (
    <div style={{ border: '1px solid #334155', borderRadius: 12, padding: 12, margin: '1.5rem 0', background: '#0b1220', color: '#e2e8f0' }}>
      <canvas ref={cvRef} width={W} height={H} style={{ width: '100%', height: 'auto', display: 'block', borderRadius: 8 }} />
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(150px,1fr))', gap: 10, marginTop: 10, fontSize: 14 }}>
        <label>
          Grid jitter r: {r.toFixed(2)}
          <input type="range" min={0} max={0.95} step={0.05} value={r} onChange={(e) => setR(Number(e.target.value))} style={{ width: '100%' }} />
        </label>
        <label>
          {smooth ? `Wave phase: ${s.toFixed(2)}` : `Jump position xi: ${s.toFixed(2)}`}
          <input type="range" min={sMin} max={sMax} step={0.01} value={Math.min(sMax, Math.max(sMin, s))} onChange={(e) => { const v = Number(e.target.value); setPlaying(false); ctl.current.s = v; setS(v) }} style={{ width: '100%' }} />
        </label>
        <label>
          Cells per wavelength N: {N}
          <input type="range" min={6} max={80} step={2} value={N} disabled={!smooth} onChange={(e) => setN(Number(e.target.value))} style={{ width: '100%' }} />
        </label>
      </div>
      <div style={{ display: 'flex', gap: 8, marginTop: 8, flexWrap: 'wrap', alignItems: 'center', fontSize: 14 }}>
        <button onClick={() => setPlaying((v) => !v)}>{playing ? 'Pause' : 'Play'}</button>
        <button onClick={() => { const v = smooth ? 0 : -1.2; ctl.current.s = v; setS(v) }}>Reset</button>
        <button onClick={() => { setSmooth((v) => !v); const v = smooth ? -1.2 : 0; ctl.current.s = v; setS(v) }}>Data: {smooth ? 'smooth sine' : 'step'}</button>
        <button onClick={() => setEpsH2((v) => !v)}>epsilon: {epsH2 ? 'h^2' : '1e-12'}</button>
        <span style={{ color: '#94a3b8', fontSize: 13 }}>
          w0 {info.w[0].toFixed(2)} · face {info.face.toFixed(3)} · {info.over > 1e-3 ? `overshoot ${info.over.toFixed(3)}` : 'bounded'}
        </span>
      </div>
    </div>
  )
}
