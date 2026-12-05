'use client'

import { useEffect, useRef, useState } from 'react'

const W = 680
const H = 440
const N = 100
const DX = 2 / N
const GAM = 1.4
const TEND = 0.1
const U0 = 2 * Math.sqrt(GAM)
const FRAMES = 300 // physical time T is spread over this many frames

// general cyclic tridiagonal: a[i] x[i-1] + b[i] x[i] + c[i] x[i+1] = d[i]
function cyclicTri(a: Float64Array, b: Float64Array, c: Float64Array, d: Float64Array) {
  const n = d.length
  const gamma = -b[0]
  const bb = Float64Array.from(b)
  bb[0] = b[0] - gamma
  bb[n - 1] = b[n - 1] - (c[n - 1] * a[0]) / gamma
  const solve = (rhs: Float64Array) => {
    const cp = new Float64Array(n), dp = new Float64Array(n), x = new Float64Array(n)
    cp[0] = c[0] / bb[0]; dp[0] = rhs[0] / bb[0]
    for (let i = 1; i < n; i++) {
      const m = bb[i] - a[i] * cp[i - 1]
      cp[i] = c[i] / m; dp[i] = (rhs[i] - a[i] * dp[i - 1]) / m
    }
    x[n - 1] = dp[n - 1]
    for (let i = n - 2; i >= 0; i--) x[i] = dp[i] - cp[i] * x[i + 1]
    return x
  }
  const y = solve(d)
  const u = new Float64Array(n); u[0] = gamma; u[n - 1] = c[n - 1]
  const z = solve(u)
  const vy = y[0] + (a[0] * y[n - 1]) / gamma, vz = z[0] + (a[0] * z[n - 1]) / gamma
  const f = vy / (1 + vz)
  for (let i = 0; i < n; i++) y[i] -= f * z[i]
  return y
}

const R = (i: number) => (i + N) % N

function pulses(eps: number) {
  const rho = new Float64Array(N), m = new Float64Array(N)
  for (let j = 0; j < N; j++) {
    const xc = -1 + (j + 0.5) * DX
    rho[j] = 0.955 + 0.5 * eps * (1 - Math.cos(2 * Math.PI * xc))
  }
  for (let j = 0; j < N; j++) {
    const xf = -1 + (j + 1) * DX
    const u = -Math.sign(xf) * Math.sqrt(GAM) * (1 - Math.cos(2 * Math.PI * xf))
    m[j] = 0.5 * (rho[j] + rho[R(j + 1)]) * u
  }
  return { rho, m }
}

function momFlux(rho: Float64Array, m: Float64Array) {
  const F = new Float64Array(N)
  for (let j = 0; j < N; j++) {
    const mc = 0.5 * (m[j] + m[R(j - 1)]), uc = mc / rho[j]
    F[j] = uc * mc - 0.5 * Math.abs(uc) * (m[j] - m[R(j - 1)])
  }
  return F
}

function exStep(rho: Float64Array, m: Float64Array, dt: number, eps: number) {
  const F = momFlux(rho, m)
  const mn = new Float64Array(N), rn = new Float64Array(N)
  for (let j = 0; j < N; j++) {
    const dp = Math.pow(rho[R(j + 1)], GAM) - Math.pow(rho[j], GAM)
    mn[j] = m[j] - (dt / DX) * (F[R(j + 1)] - F[j]) - (dt / (eps * eps * DX)) * dp
  }
  for (let j = 0; j < N; j++) rn[j] = rho[j] - (dt / DX) * (mn[j] - mn[R(j - 1)])
  return { rho: rn, m: mn }
}

function siStep(rho: Float64Array, m: Float64Array, dt: number, eps: number) {
  const F = momFlux(rho, m)
  const ms = new Float64Array(N), rs = new Float64Array(N)
  for (let j = 0; j < N; j++) ms[j] = m[j] - (dt / DX) * (F[R(j + 1)] - F[j])
  for (let j = 0; j < N; j++) rs[j] = rho[j] - (dt / DX) * (ms[j] - ms[R(j - 1)])
  const k = (dt * dt) / (eps * eps * DX * DX)
  let r = Float64Array.from(rho)
  const a = new Float64Array(N), b = new Float64Array(N), c = new Float64Array(N), res = new Float64Array(N), d = new Float64Array(N)
  for (let it = 0; it < 4; it++) {
    for (let j = 0; j < N; j++) d[j] = GAM * Math.pow(r[j], GAM - 1)
    for (let j = 0; j < N; j++) {
      const p = (i: number) => Math.pow(r[R(i)], GAM)
      res[j] = r[j] - k * (p(j + 1) - 2 * p(j) + p(j - 1)) - rs[j]
      a[j] = -k * d[R(j - 1)]; b[j] = 1 + 2 * k * d[j]; c[j] = -k * d[R(j + 1)]
    }
    const dr = cyclicTri(a, b, c, res)
    for (let j = 0; j < N; j++) r[j] -= dr[j]
  }
  const mn = new Float64Array(N)
  for (let j = 0; j < N; j++) mn[j] = ms[j] - (dt / (eps * eps * DX)) * (Math.pow(r[R(j + 1)], GAM) - Math.pow(r[j], GAM))
  return { rho: r, m: mn }
}

const rms = (m: Float64Array) => {
  let mean = 0; for (let j = 0; j < N; j++) mean += m[j]; mean /= N
  let s = 0; for (let j = 0; j < N; j++) s += (m[j] - mean) ** 2
  return Math.sqrt(s / N)
}
const A0 = rms(pulses(0.1).m)

type Run = { rho: Float64Array; m: Float64Array; t: number; n: number; dead: boolean; hist: [number, number][] }
type Sim = { ex: Run; si: Run; m0: Float64Array; target: number }

function mkRun(eps: number): Run {
  const p = pulses(eps)
  return { ...p, t: 0, n: 0, dead: false, hist: [[0, rms(p.m) / A0]] }
}
function init(eps: number): Sim {
  return { ex: mkRun(eps), si: mkRun(eps), m0: pulses(eps).m, target: 0 }
}

export function AllMachPulseCollisionRace() {
  const [logEps, setLogEps] = useState(-1)
  const [cfl, setCfl] = useState(0.5)
  const [exSameDt, setExSameDt] = useState(false)
  const [playing, setPlaying] = useState(false)
  const [, setTick] = useState(0)
  const cvRef = useRef<HTMLCanvasElement>(null)
  const eps = Math.pow(10, logEps)
  const dtSi = (cfl * DX) / U0
  const P = useRef({ eps, dtSi, exSameDt })
  P.current = { eps, dtSi, exSameDt }
  const sim = useRef<Sim>(init(0.1))

  const reset = (e = eps) => { sim.current = init(e); setTick((t) => t + 1) }

  const advance = (s: Sim, target: number) => {
    const { eps: e, dtSi: hs, exSameDt: same } = P.current
    const ex = s.ex, si = s.si
    let guard = 0
    while (!ex.dead && ex.t < target - 1e-12 && guard++ < 5000) {
      let umax = 0, rmax = 0
      for (let j = 0; j < N; j++) {
        umax = Math.max(umax, Math.abs(ex.m[j]) / Math.min(ex.rho[j], ex.rho[R(j + 1)]))
        rmax = Math.max(rmax, ex.rho[j])
      }
      const c = Math.sqrt(GAM * Math.pow(rmax, GAM - 1))
      const dt = Math.min(same ? hs : (0.5 * DX) / (umax + c / e), TEND - ex.t)
      const o = exStep(ex.rho, ex.m, dt, e)
      ex.rho = o.rho; ex.m = o.m; ex.t += dt; ex.n++
      let ok = true
      for (let j = 0; j < N; j++) if (!(ex.rho[j] > 0 && Math.abs(ex.m[j]) < 1e6)) ok = false
      if (!ok) ex.dead = true
      else ex.hist.push([ex.t, rms(ex.m) / A0])
    }
    while (si.t < target - 1e-12) {
      const dt = Math.min(hs, TEND - si.t)
      const o = siStep(si.rho, si.m, dt, e)
      si.rho = o.rho; si.m = o.m; si.t += dt; si.n++
      si.hist.push([si.t, rms(si.m) / A0])
    }
  }

  // Step = one semi-implicit step; explicit catches up to the same physical time
  const stepOnce = () => {
    const s = sim.current
    if (s.si.t >= TEND - 1e-12) return
    s.target = Math.min(TEND, s.si.t + P.current.dtSi)
    advance(s, s.target)
  }

  useEffect(() => {
    if (!playing) return
    let raf = 0, f = 0
    const loop = () => {
      const s = sim.current
      if (s.target < TEND) {
        s.target = Math.min(TEND, s.target + TEND / FRAMES)
        advance(s, s.target)
      } else setPlaying(false)
      if (f++ % 10 === 0) setTick((t) => t + 1)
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
    g.fillStyle = '#0b1220'; g.fillRect(0, 0, W, H)
    // top: momentum profiles
    const x0 = 50, y0 = 28, w = 600, h = 220
    g.strokeStyle = '#334155'; g.strokeRect(x0, y0, w, h)
    const mMax = 4.5
    const Y = (v: number) => y0 + h / 2 - (Math.max(-mMax, Math.min(mMax, v)) / mMax) * (h / 2)
    g.beginPath(); g.moveTo(x0, Y(0)); g.lineTo(x0 + w, Y(0)); g.stroke()
    const prof = (m: Float64Array, col: string, dash: number[] = []) => {
      g.strokeStyle = col; g.lineWidth = 2; g.setLineDash(dash); g.beginPath()
      for (let j = 0; j < N; j++) { const X = x0 + ((j + 1) / N) * w; j ? g.lineTo(X, Y(m[j])) : g.moveTo(X, Y(m[j])) }
      g.stroke(); g.setLineDash([])
    }
    prof(s.m0, '#64748b', [4, 4])
    if (!s.ex.dead) prof(s.ex.m, '#f87171')
    prof(s.si.m, '#38bdf8')
    g.fillStyle = '#e2e8f0'; g.font = '13px monospace'
    g.fillText(`momentum m(x)   t = ${s.target.toFixed(4)} / ${TEND}`, x0, y0 - 9)
    g.fillText('-1', x0 - 8, y0 + h + 15); g.fillText('x', x0 + w / 2, y0 + h + 15); g.fillText('1', x0 + w - 4, y0 + h + 15)
    g.fillText(`${mMax}`, x0 - 30, y0 + 10); g.fillText(`-${mMax}`, x0 - 38, y0 + h)
    if (s.ex.dead) { g.fillStyle = '#f87171'; g.font = 'bold 16px monospace'; g.fillText(`EXPLICIT BLEW UP after ${s.ex.n} steps`, x0 + 150, y0 + 30) }
    // bottom: wave rms history
    const hx = 50, hy = 290, hw = 600, hh = 110
    g.strokeStyle = '#334155'; g.strokeRect(hx, hy, hw, hh)
    const HX = (t: number) => hx + (t / TEND) * hw
    const HY = (v: number) => hy + hh - (Math.min(v, 1.2) / 1.2) * hh
    g.strokeStyle = '#475569'; g.setLineDash([3, 3]); g.beginPath(); g.moveTo(hx, HY(1)); g.lineTo(hx + hw, HY(1)); g.stroke(); g.setLineDash([])
    const hist = (hs: [number, number][], col: string) => {
      g.strokeStyle = col; g.lineWidth = 2; g.beginPath()
      hs.forEach(([t, v], i) => (i ? g.lineTo(HX(t), HY(v)) : g.moveTo(HX(t), HY(v))))
      g.stroke()
    }
    hist(s.ex.hist, '#f87171'); hist(s.si.hist, '#38bdf8')
    g.fillStyle = '#e2e8f0'; g.font = '12px monospace'
    g.fillText('acoustic wave rms / initial', hx, hy - 7)
    g.fillText('1', hx - 12, HY(1) + 4); g.fillText('0', hx - 12, hy + hh); g.fillText('t →', hx + hw - 26, hy + hh + 15)
    g.fillStyle = '#f87171'; g.fillText('— explicit (dt from |u|+c/ε)', 50, H - 12)
    g.fillStyle = '#38bdf8'; g.fillText('— semi-implicit (dt from |u|)', 300, H - 12)
    g.fillStyle = '#64748b'; g.fillText('-- t=0', 560, H - 12)
  }

  useEffect(() => { draw() })

  const s = sim.current
  const acfl = (Math.sqrt(GAM) * dtSi) / (eps * DX)
  const exRms = s.ex.hist[s.ex.hist.length - 1][1], siRms = s.si.hist[s.si.hist.length - 1][1]
  const btn = { whiteSpace: 'nowrap' as const, padding: '6px 10px', borderRadius: 6, background: '#1e293b', color: '#e2e8f0', border: '1px solid #475569' }
  return (
    <div style={{ border: '1px solid #334155', borderRadius: 12, padding: 12, margin: '1.5rem 0', background: '#0b1220', color: '#e2e8f0' }}>
      <canvas ref={cvRef} width={W} height={H} style={{ width: '100%', height: 'auto', display: 'block', borderRadius: 8 }} />
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(170px,1fr))', gap: 10, marginTop: 10, fontSize: 14 }}>
        <label>
          ε (Mach scale): {eps < 0.01 ? eps.toFixed(4) : eps.toFixed(3)}
          <input type="range" min={-2.5} max={-0.5} step={0.05} value={logEps} onChange={(e) => { const v = Number(e.target.value); setPlaying(false); setLogEps(v); reset(Math.pow(10, v)) }} style={{ width: '100%' }} />
        </label>
        <label>
          SI flow CFL: {cfl.toFixed(2)}
          <input type="range" min={0.02} max={0.5} step={0.02} value={cfl} onChange={(e) => { setPlaying(false); setCfl(Number(e.target.value)); reset() }} style={{ width: '100%' }} />
        </label>
        <label style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
          <input type="checkbox" checked={exSameDt} onChange={(e) => { setPlaying(false); setExSameDt(e.target.checked); reset() }} />
          explicit uses the SI Δt
        </label>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'end' }}>
          <button style={btn} onClick={() => { if (s.target >= TEND) reset(); setPlaying(!playing) }}>{playing ? 'Pause' : 'Play'}</button>
          <button style={btn} onClick={() => { setPlaying(false); stepOnce(); setTick((t) => t + 1) }}>Step</button>
          <button style={btn} onClick={() => { setPlaying(false); reset() }}>Reset</button>
        </div>
      </div>
      <div style={{ fontFamily: 'monospace', fontSize: 13, marginTop: 8, lineHeight: 1.6 }}>
        N = {N} · SI Δt = {dtSi.toFixed(5)} · acoustic CFL of SI = {acfl.toFixed(1)}
        <br />
        <span style={{ color: '#f87171' }}>EX steps {s.ex.n}{s.ex.dead ? ' (blew up)' : ''} · wave rms {s.ex.dead ? '—' : exRms.toFixed(3)}</span>
        {' · '}
        <span style={{ color: '#38bdf8' }}>SI steps {s.si.n} · wave rms {siRms.toFixed(3)}</span>
        {' · '}step ratio {s.si.n ? (s.ex.n / s.si.n).toFixed(1) : '—'}×
      </div>
    </div>
  )
}
