'use client'

import { useEffect, useRef, useState } from 'react'

const W = 680
const H = 400
const N = 64
const DX = 1 / N
const U0 = 1 // flow speed that sets the semi-implicit time step

// cyclic tridiagonal solve: a x[i-1] + b x[i] + c x[i+1] = d (constant coefficients)
function cyclicSolve(a: number, b: number, c: number, d: Float64Array) {
  const n = d.length
  const gamma = -b
  const bb = new Float64Array(n).fill(b)
  bb[0] = b - gamma
  bb[n - 1] = b - (a * c) / gamma
  const solve = (rhs: Float64Array) => {
    const cp = new Float64Array(n), dp = new Float64Array(n), x = new Float64Array(n)
    cp[0] = c / bb[0]; dp[0] = rhs[0] / bb[0]
    for (let i = 1; i < n; i++) {
      const m = bb[i] - a * cp[i - 1]
      cp[i] = c / m; dp[i] = (rhs[i] - a * dp[i - 1]) / m
    }
    x[n - 1] = dp[n - 1]
    for (let i = n - 2; i >= 0; i--) x[i] = dp[i] - cp[i] * x[i + 1]
    return x
  }
  const y = solve(d)
  const u = new Float64Array(n); u[0] = gamma; u[n - 1] = a
  const z = solve(u)
  const fact = (y[0] + (c * y[n - 1]) / gamma) / (1 + z[0] + (c * z[n - 1]) / gamma)
  for (let i = 0; i < n; i++) y[i] -= fact * z[i]
  return y
}

type Sim = { rEx: Float64Array; mEx: Float64Array; rSi: Float64Array; mSi: Float64Array; n: number; t: number; blown: boolean }

function init(k: number): Sim {
  const rEx = new Float64Array(N), rSi = new Float64Array(N)
  for (let j = 0; j < N; j++) rEx[j] = rSi[j] = Math.sin(2 * Math.PI * k * (j + 0.5) * DX)
  return { rEx, mEx: new Float64Array(N), rSi, mSi: new Float64Array(N), n: 0, t: 0, blown: false }
}

export function SemiImplicitAcousticCflLab() {
  const [logEps, setLogEps] = useState(-1)
  const [cfl, setCfl] = useState(0.5)
  const [k, setK] = useState(4)
  const [playing, setPlaying] = useState(false)
  const [, setTick] = useState(0)
  const cvRef = useRef<HTMLCanvasElement>(null)
  const sim = useRef<Sim>(init(4))
  const P = useRef({ eps: 0.1, dt: 0.5 * DX, k: 4 })
  const eps = Math.pow(10, logEps)
  const dt = (cfl * DX) / U0
  P.current = { eps, dt, k }
  const nuMax = (dt / (eps * DX)) * 2 // c = 1, highest mode
  const nuK = (dt / (eps * DX)) * 2 * Math.abs(Math.sin(Math.PI * k * DX))
  const gEx = nuK <= 2 ? 1 : (nuK * nuK) / 2 - 1 + Math.sqrt(Math.pow(nuK * nuK / 2 - 1, 2) - 1)
  const gSi = 1 / Math.sqrt(1 + nuK * nuK)

  const reset = (kk = k) => { sim.current = init(kk); setTick((t) => t + 1) }

  const step = (s: Sim) => {
    const { eps: e, dt: h } = P.current
    const q = h / (e * e * DX)
    // explicit forward-backward
    if (!s.blown) {
      for (let j = 0; j < N; j++) s.mEx[j] -= q * (s.rEx[(j + 1) % N] - s.rEx[j])
      for (let j = 0; j < N; j++) s.rEx[j] -= (h / DX) * (s.mEx[j] - s.mEx[(j - 1 + N) % N])
      let mx = 0
      for (let j = 0; j < N; j++) mx = Math.max(mx, Math.abs(s.rEx[j]))
      if (!(mx < 1e3)) s.blown = true
    }
    // semi-implicit: rho - K L rho = rho*
    const K = Math.pow(h / (e * DX), 2)
    const rs = new Float64Array(N)
    for (let j = 0; j < N; j++) rs[j] = s.rSi[j] - (h / DX) * (s.mSi[j] - s.mSi[(j - 1 + N) % N])
    const rn = cyclicSolve(-K, 1 + 2 * K, -K, rs)
    for (let j = 0; j < N; j++) s.mSi[j] -= q * (rn[(j + 1) % N] - rn[j])
    s.rSi = rn
    s.n++; s.t += h
  }

  useEffect(() => {
    if (!playing) return
    let raf = 0, f = 0
    const loop = () => {
      if (f % 6 === 0) { step(sim.current); if (f % 12 === 0) setTick((t) => t + 1) }
      f++
      draw()
      raf = requestAnimationFrame(loop)
    }
    raf = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(raf)
  }, [playing])

  const draw = () => {
    const cv = cvRef.current; if (!cv) return
    const g = cv.getContext('2d'); if (!g) return
    const s = sim.current
    const { eps: e, k: kk } = P.current
    g.fillStyle = '#0b1220'; g.fillRect(0, 0, W, H)
    // left: wave field
    const x0 = 40, y0 = 30, w = 380, h = 300, mid = y0 + h / 2, amp = h / 2.6
    g.strokeStyle = '#334155'; g.strokeRect(x0, y0, w, h)
    g.beginPath(); g.moveTo(x0, mid); g.lineTo(x0 + w, mid); g.stroke()
    const om = (2 / (e * DX)) * Math.sin(Math.PI * kk * DX) // discrete acoustic frequency
    const line = (fn: (j: number) => number, col: string, dash: number[] = []) => {
      g.strokeStyle = col; g.setLineDash(dash); g.lineWidth = 2; g.beginPath()
      for (let j = 0; j < N; j++) {
        const v = Math.max(-1.25, Math.min(1.25, fn(j)))
        const X = x0 + ((j + 0.5) / N) * w, Y = mid - v * amp
        j ? g.lineTo(X, Y) : g.moveTo(X, Y)
      }
      g.stroke(); g.setLineDash([])
    }
    line((j) => Math.cos(om * s.t) * Math.sin(2 * Math.PI * kk * (j + 0.5) * DX), '#94a3b8', [5, 4])
    if (!s.blown) line((j) => s.rEx[j], '#f87171')
    line((j) => s.rSi[j], '#38bdf8')
    g.fillStyle = '#e2e8f0'; g.font = '13px monospace'
    g.fillText("density perturbation ρ'/ε (standing acoustic wave)", x0, y0 - 10)
    g.fillText('x →', x0 + w - 30, y0 + h + 16)
    if (s.blown) { g.fillStyle = '#f87171'; g.font = 'bold 18px monospace'; g.fillText('EXPLICIT BLEW UP', x0 + 100, y0 + 40) }
    // right: amplification factor vs nu
    const px = 470, py = 30, pw = 190, ph = 300
    g.strokeStyle = '#334155'; g.strokeRect(px, py, pw, ph)
    const nuMaxPlot = 10
    const X = (nu: number) => px + (nu / nuMaxPlot) * pw
    const Y = (G: number) => py + ph - (Math.min(G, 2) / 2) * ph
    g.strokeStyle = '#475569'; g.beginPath(); g.moveTo(px, Y(1)); g.lineTo(px + pw, Y(1)); g.stroke()
    g.beginPath(); g.moveTo(X(2), py); g.lineTo(X(2), py + ph); g.stroke()
    const curve = (fn: (nu: number) => number, col: string) => {
      g.strokeStyle = col; g.lineWidth = 2; g.beginPath()
      for (let i = 0; i <= 100; i++) { const nu = (i / 100) * nuMaxPlot; i ? g.lineTo(X(nu), Y(fn(nu))) : g.moveTo(X(nu), Y(fn(nu))) }
      g.stroke()
    }
    curve((nu) => (nu <= 2 ? 1 : (nu * nu) / 2 - 1 + Math.sqrt(Math.pow(nu * nu / 2 - 1, 2) - 1)), '#f87171')
    curve((nu) => 1 / Math.sqrt(1 + nu * nu), '#38bdf8')
    const nu = (P.current.dt / (e * DX)) * 2 * Math.abs(Math.sin(Math.PI * kk * DX))
    const ge = nu <= 2 ? 1 : (nu * nu) / 2 - 1 + Math.sqrt(Math.pow(nu * nu / 2 - 1, 2) - 1)
    const nx = X(Math.min(nu, nuMaxPlot))
    g.fillStyle = '#f87171'; g.beginPath(); g.arc(nx, Y(ge), 5, 0, 7); g.fill()
    g.fillStyle = '#38bdf8'; g.beginPath(); g.arc(nx, Y(1 / Math.sqrt(1 + nu * nu)), 5, 0, 7); g.fill()
    g.fillStyle = '#e2e8f0'; g.font = '12px monospace'
    g.fillText('|G| per step', px, py - 10)
    g.fillText('ν = c·Δt/(ε·Δx)·2sin(kΔx/2)', px - 30, py + ph + 16)
    g.fillText('1', px - 12, Y(1) + 4); g.fillText('2', X(2) - 4, py + ph + 30); g.fillText('10', px + pw - 14, py + ph + 30)
    // legend
    g.font = '12px monospace'
    g.fillStyle = '#f87171'; g.fillText('— explicit', 40, H - 22)
    g.fillStyle = '#38bdf8'; g.fillText('— semi-implicit', 150, H - 22)
    g.fillStyle = '#94a3b8'; g.fillText('-- exact (no damping)', 300, H - 22)
  }

  useEffect(() => { draw() })

  const s = sim.current
  const amp = (r: Float64Array) => { let m = 0; for (let j = 0; j < N; j++) m = Math.max(m, Math.abs(r[j])); return m }
  const btn = { whiteSpace: 'nowrap' as const, padding: '6px 10px', borderRadius: 6, background: '#1e293b', color: '#e2e8f0', border: '1px solid #475569' }
  return (
    <div style={{ border: '1px solid #334155', borderRadius: 12, padding: 12, margin: '1.5rem 0', background: '#0b1220', color: '#e2e8f0' }}>
      <canvas ref={cvRef} width={W} height={H} style={{ width: '100%', height: 'auto', display: 'block', borderRadius: 8 }} />
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(160px,1fr))', gap: 10, marginTop: 10, fontSize: 14 }}>
        <label>
          Mach scale ε: {eps < 0.01 ? eps.toExponential(1) : eps.toFixed(3)}
          <input type="range" min={-3} max={0} step={0.05} value={logEps} onChange={(e) => { setLogEps(Number(e.target.value)); reset() }} style={{ width: '100%' }} />
        </label>
        <label>
          Flow CFL (u·Δt/Δx): {cfl.toFixed(2)}
          <input type="range" min={0.02} max={1} step={0.02} value={cfl} onChange={(e) => { setCfl(Number(e.target.value)); reset() }} style={{ width: '100%' }} />
        </label>
        <label>
          Wavenumber k: {k}
          <input type="range" min={1} max={16} step={1} value={k} onChange={(e) => { const v = Number(e.target.value); setK(v); reset(v) }} style={{ width: '100%' }} />
        </label>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'end' }}>
          <button style={btn} onClick={() => setPlaying(!playing)}>{playing ? 'Pause' : 'Play'}</button>
          <button style={btn} onClick={() => { setPlaying(false); step(sim.current); setTick((t) => t + 1) }}>Step</button>
          <button style={btn} onClick={() => { setPlaying(false); reset() }}>Reset</button>
        </div>
      </div>
      <div style={{ fontFamily: 'monospace', fontSize: 13, marginTop: 8, lineHeight: 1.6 }}>
        step {s.n} · Δt = {dt.toExponential(2)} · acoustic CFL (k=N/2) = {(nuMax / 2).toFixed(2)} · ν(k) = {nuK.toFixed(2)}
        <br />
        <span style={{ color: '#f87171' }}>explicit |G| = {gEx.toFixed(3)} · amp {s.blown ? '∞' : amp(s.rEx).toFixed(3)}</span>
        {' · '}
        <span style={{ color: '#38bdf8' }}>semi-implicit |G| = {gSi.toFixed(3)} · amp {amp(s.rSi).toExponential(2)}</span>
      </div>
    </div>
  )
}
