'use client'

import { useEffect, useRef, useState } from 'react'

const W = 640
const H = 470
const GAM = 1.4
const T_END = 0.5
const CFL = 0.8

type Sim = {
  n: number
  Q: Float64Array[] // rho, rho u, rho v, E
  t: number
  k: number
  ke0: number
  ke: number
  peak: number
  dpNow: number
  done: boolean
  hist: { t: number; ke: number; dp: number }[]
}

function initGresho(n: number, mach: number): Sim {
  const N = n * n
  const Q = [0, 1, 2, 3].map(() => new Float64Array(N))
  const p0 = 1 / (GAM * mach * mach)
  let ke0 = 0
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    const dx = (i + 0.5) / n - 0.5, dy = (j + 0.5) / n - 0.5
    const r = Math.sqrt(dx * dx + dy * dy) + 1e-14
    const ut = r < 0.2 ? 5 * r : r < 0.4 ? 2 - 5 * r : 0
    const dp = r < 0.2 ? 12.5 * r * r : r < 0.4 ? 12.5 * r * r + 4 - 20 * r + 4 * Math.log(5 * r) : -2 + 4 * Math.log(2)
    const u = (-ut * dy) / r, v = (ut * dx) / r, p = p0 + dp
    const c = i * n + j
    Q[0][c] = 1; Q[1][c] = u; Q[2][c] = v
    Q[3][c] = p / (GAM - 1) + 0.5 * (u * u + v * v)
    ke0 += 0.5 * (u * u + v * v)
  }
  return { n, Q, t: 0, k: 0, ke0, ke: 1, peak: 0, dpNow: 0, done: false, hist: [{ t: 0, ke: 1, dp: 0.773 }] }
}

const out = new Float64Array(4)
const FL = new Float64Array(4)
const FR = new Float64Array(4)

function starFlux(r: number, un: number, ut: number, p: number, S: number, Ss: number, o: Float64Array) {
  const E = p / (GAM - 1) + 0.5 * r * (un * un + ut * ut)
  const c = (r * (S - un)) / (S - Ss)
  o[0] = r * un + S * (c - r)
  o[1] = r * un * un + p + S * (c * Ss - r * un)
  o[2] = r * un * ut + S * (c * ut - r * ut)
  o[3] = (E + p) * un + S * (c * (E / r + (Ss - un) * (Ss + p / (r * (S - un)))) - E)
}

// HLLC flux in (normal, tangential) frame; fix = Thornber velocity reconstruction
function hllc(rL: number, unL: number, utL: number, pL: number, rR: number, unR: number, utR: number, pR: number, fix: boolean) {
  const aL = Math.sqrt((GAM * pL) / rL), aR = Math.sqrt((GAM * pR) / rR)
  if (fix) {
    const f = Math.min(1, Math.max(Math.hypot(unL, utL) / aL, Math.hypot(unR, utR) / aR))
    const mn = 0.5 * (unL + unR), dn = 0.5 * (unR - unL)
    const mt = 0.5 * (utL + utR), dt = 0.5 * (utR - utL)
    unL = mn - f * dn; unR = mn + f * dn; utL = mt - f * dt; utR = mt + f * dt
  }
  const SL = Math.min(unL - aL, unR - aR), SR = Math.max(unL + aL, unR + aR)
  const Ss = (pR - pL + rL * unL * (SL - unL) - rR * unR * (SR - unR)) / (rL * (SL - unL) - rR * (SR - unR))
  if (Ss >= 0) { starFlux(rL, unL, utL, pL, SL, Ss, FL); out.set(FL) } else { starFlux(rR, unR, utR, pR, SR, Ss, FR); out.set(FR) }
}

function stepSim(s: Sim, fix: boolean, P: Float64Array[], Fx: Float64Array[], Gy: Float64Array[]) {
  const { n, Q } = s
  const N = n * n, dx = 1 / n
  let smax = 0
  for (let c = 0; c < N; c++) {
    const r = Q[0][c], u = Q[1][c] / r, v = Q[2][c] / r
    const p = (GAM - 1) * (Q[3][c] - 0.5 * r * (u * u + v * v))
    P[0][c] = r; P[1][c] = u; P[2][c] = v; P[3][c] = p
    smax = Math.max(smax, Math.abs(u) + Math.abs(v) + 2 * Math.sqrt((GAM * p) / r))
  }
  const dt = (CFL * dx) / smax
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    const c = i * n + j
    const cx = ((i + 1) % n) * n + j
    hllc(P[0][c], P[1][c], P[2][c], P[3][c], P[0][cx], P[1][cx], P[2][cx], P[3][cx], fix)
    Fx[0][c] = out[0]; Fx[1][c] = out[1]; Fx[2][c] = out[2]; Fx[3][c] = out[3]
    const cy = i * n + ((j + 1) % n)
    hllc(P[0][c], P[2][c], P[1][c], P[3][c], P[0][cy], P[2][cy], P[1][cy], P[3][cy], fix)
    Gy[0][c] = out[0]; Gy[1][c] = out[2]; Gy[2][c] = out[1]; Gy[3][c] = out[3]
  }
  const lam = dt / dx
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    const c = i * n + j
    const cw = ((i - 1 + n) % n) * n + j, cs = i * n + ((j - 1 + n) % n)
    for (let q = 0; q < 4; q++) Q[q][c] -= lam * (Fx[q][c] - Fx[q][cw] + Gy[q][c] - Gy[q][cs])
  }
  s.t += dt; s.k += 1
  // diagnostics
  let pmin = Infinity, pmax = -Infinity, ke = 0
  for (let c = 0; c < N; c++) {
    const r = Q[0][c], u = Q[1][c] / r, v = Q[2][c] / r
    const p = (GAM - 1) * (Q[3][c] - 0.5 * r * (u * u + v * v))
    if (p < pmin) pmin = p
    if (p > pmax) pmax = p
    ke += 0.5 * r * (u * u + v * v)
  }
  s.dpNow = pmax - pmin
  if (s.k >= 10) s.peak = Math.max(s.peak, s.dpNow)
  s.ke = ke / s.ke0
  if (s.t >= T_END - 1e-12) s.done = true
}

function color(v: number) {
  // diverging: blue (-) / dark (0) / red (+), v in [-1,1]
  const x = Math.max(-1, Math.min(1, v))
  if (x >= 0) return `rgb(${Math.round(20 + 228 * x)},${Math.round(30 + 80 * x)},${Math.round(50 + 20 * x)})`
  return `rgb(${Math.round(20 + 40 * -x)},${Math.round(30 + 120 * -x)},${Math.round(50 + 200 * -x)})`
}

export function GreshoLowMachRace() {
  const cvRef = useRef<HTMLCanvasElement>(null)
  const [logM, setLogM] = useState(-2)
  const [n, setN] = useState(32)
  const [playing, setPlaying] = useState(false)
  const [read, setRead] = useState({ a: { k: 0, t: 0, ke: 1, peak: 0 }, b: { k: 0, t: 0, ke: 1, peak: 0 } })
  const mach = Math.pow(10, logM)
  const simsRef = useRef<Sim[]>([])
  const bufRef = useRef<Float64Array[][]>([])
  const frameRef = useRef(0)

  const reset = () => {
    simsRef.current = [initGresho(n, mach), initGresho(n, mach)]
    const N = n * n
    bufRef.current = [0, 1, 2].map(() => [0, 1, 2, 3].map(() => new Float64Array(N)))
    syncRead()
  }
  const syncRead = () => {
    const [a, b] = simsRef.current
    if (!a) return
    setRead({ a: { k: a.k, t: a.t, ke: a.ke, peak: a.peak }, b: { k: b.k, t: b.t, ke: b.ke, peak: b.peak } })
  }
  const advance = (steps: number) => {
    const [P, Fx, Gy] = bufRef.current
    simsRef.current.forEach((s, idx) => {
      for (let m = 0; m < steps && !s.done; m++) {
        stepSim(s, idx === 1, P, Fx, Gy)
        if (s.k % 5 === 0 || s.done) s.hist.push({ t: s.t, ke: s.ke, dp: s.dpNow })
      }
    })
  }

  const draw = () => {
    const cv = cvRef.current
    const sims = simsRef.current
    if (!cv || sims.length < 2) return
    const ctx = cv.getContext('2d')!
    ctx.fillStyle = '#0b1220'; ctx.fillRect(0, 0, W, H)
    ctx.font = '12px JetBrains Mono, monospace'
    const size = 230, gap = 40, ox = 60, oy = 28
    const labels = ['HLLC (f = 1)', 'HLLC + low-Mach fix']
    const cols = ['#f87171', '#60a5fa']
    sims.forEach((s, idx) => {
      const x0 = ox + idx * (size + gap)
      const nn = s.n, cs = size / nn
      let pm = 0
      for (let c = 0; c < nn * nn; c++) {
        const r = s.Q[0][c], u = s.Q[1][c] / r, v = s.Q[2][c] / r
        pm += (GAM - 1) * (s.Q[3][c] - 0.5 * r * (u * u + v * v))
      }
      pm /= nn * nn
      for (let i = 0; i < nn; i++) for (let j = 0; j < nn; j++) {
        const c = i * nn + j
        const r = s.Q[0][c], u = s.Q[1][c] / r, v = s.Q[2][c] / r
        const p = (GAM - 1) * (s.Q[3][c] - 0.5 * r * (u * u + v * v))
        ctx.fillStyle = color((p - pm) / 1.0)
        ctx.fillRect(x0 + i * cs, oy + size - (j + 1) * cs, cs + 0.5, cs + 0.5)
      }
      // velocity arrows (coarse)
      ctx.strokeStyle = 'rgba(226,232,240,0.7)'
      const sk = Math.max(1, Math.round(nn / 10))
      for (let i = sk >> 1; i < nn; i += sk) for (let j = sk >> 1; j < nn; j += sk) {
        const c = i * nn + j
        const u = s.Q[1][c] / s.Q[0][c], v = s.Q[2][c] / s.Q[0][c]
        const px = x0 + (i + 0.5) * cs, py = oy + size - (j + 0.5) * cs
        ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(px + u * 18, py - v * 18); ctx.stroke()
      }
      ctx.strokeStyle = cols[idx]; ctx.strokeRect(x0, oy, size, size)
      ctx.fillStyle = cols[idx]; ctx.fillText(labels[idx], x0, oy - 8)
    })
    // colorbar
    const bx = ox + 2 * size + gap + 18
    for (let q = 0; q < 100; q++) { ctx.fillStyle = color(1 - q / 50); ctx.fillRect(bx, oy + q * 2.3, 12, 2.4) }
    ctx.fillStyle = '#94a3b8'; ctx.fillText('+1', bx + 16, oy + 8); ctx.fillText('0', bx + 16, oy + 118); ctx.fillText('-1', bx + 16, oy + 230)
    ctx.fillText('(p-p_mean)', bx - 18, oy + 250); ctx.fillText('/ rho u^2', bx - 10, oy + 264)

    // history charts
    const gy = 300, gh = 130, gw = 250
    const charts: { x: number; title: string; key: 'ke' | 'dp'; max: number; ref?: number }[] = [
      { x: 60, title: 'KE / KE0', key: 'ke', max: 1.05 },
      { x: 360, title: 'pmax - pmin  [rho u^2]', key: 'dp', max: 6, ref: 0.773 },
    ]
    for (const ch of charts) {
      ctx.strokeStyle = '#334155'; ctx.strokeRect(ch.x, gy, gw, gh)
      ctx.fillStyle = '#94a3b8'; ctx.fillText(ch.title, ch.x, gy - 6)
      ctx.fillStyle = '#64748b'
      ctx.fillText('0', ch.x - 12, gy + gh); ctx.fillText(ch.max.toFixed(ch.max < 2 ? 2 : 0), ch.x - 34, gy + 10)
      ctx.fillText('t = 0', ch.x, gy + gh + 14); ctx.fillText(`t = ${T_END}`, ch.x + gw - 46, gy + gh + 14)
      if (ch.ref) {
        const y = gy + gh - (ch.ref / ch.max) * gh
        ctx.setLineDash([5, 4]); ctx.strokeStyle = '#4ade80'
        ctx.beginPath(); ctx.moveTo(ch.x, y); ctx.lineTo(ch.x + gw, y); ctx.stroke(); ctx.setLineDash([])
        ctx.fillStyle = '#4ade80'; ctx.fillText('exact 0.773', ch.x + gw - 90, y - 4)
      }
      sims.forEach((s, idx) => {
        ctx.strokeStyle = cols[idx]; ctx.lineWidth = 1.8; ctx.beginPath()
        s.hist.forEach((h, m) => {
          const X = ch.x + (h.t / T_END) * gw
          const Y = gy + gh - (Math.min(h[ch.key], ch.max) / ch.max) * gh
          m ? ctx.lineTo(X, Y) : ctx.moveTo(X, Y)
        })
        ctx.stroke(); ctx.lineWidth = 1
      })
    }
  }

  useEffect(() => { reset(); draw() // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [logM, n])

  useEffect(() => {
    let id = 0
    const spf = Math.max(1, Math.round(0.25 / mach))
    const loop = () => {
      if (playing) {
        advance(spf)
        frameRef.current += 1
        if (frameRef.current % 10 === 0) syncRead()
        if (simsRef.current.every((s) => s.done)) { syncRead(); setPlaying(false) }
      }
      draw()
      id = requestAnimationFrame(loop)
    }
    id = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(id)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playing, logM, n])

  const btn = { padding: '4px 12px', borderRadius: 6, border: '1px solid #475569', background: '#1e293b', color: '#e2e8f0', cursor: 'pointer' }
  const row = (lab: string, r: { k: number; t: number; ke: number; peak: number }, col: string) => (
    <div style={{ color: col }}>
      {lab}: steps {r.k} | t = {r.t.toFixed(3)} | KE/KE0 = <b>{r.ke.toFixed(3)}</b> | peak dp = <b>{r.peak.toFixed(3)}</b>
    </div>
  )
  return (
    <div style={{ border: '1px solid #334155', borderRadius: 12, padding: 12, margin: '1.5rem 0', background: '#0b1220', color: '#e2e8f0' }}>
      <canvas ref={cvRef} width={W} height={H} style={{ width: '100%', height: 'auto', display: 'block', borderRadius: 8 }} />
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(170px,1fr))', gap: 10, marginTop: 10, fontSize: 14 }}>
        <label>Mach M: <b>{mach < 0.01 ? mach.toExponential(1) : mach.toFixed(3)}</b>
          <input type="range" min={-2.3} max={-0.5} step={0.05} value={logM} onChange={(e) => { setPlaying(false); setLogM(Number(e.target.value)) }} style={{ width: '100%' }} />
        </label>
        <label>Grid n x n: <b>{n}</b>
          <input type="range" min={16} max={48} step={8} value={n} onChange={(e) => { setPlaying(false); setN(Number(e.target.value)) }} style={{ width: '100%' }} />
        </label>
      </div>
      <div style={{ display: 'flex', gap: 8, marginTop: 8, flexWrap: 'wrap' }}>
        <button style={btn} onClick={() => setPlaying((p) => !p)}>{playing ? 'Pause' : 'Play'}</button>
        <button style={btn} onClick={() => { advance(Math.max(1, Math.round(0.25 / mach))); syncRead(); draw() }}>Step</button>
        <button style={btn} onClick={() => { setPlaying(false); reset(); draw() }}>Reset</button>
      </div>
      <div style={{ fontFamily: 'monospace', fontSize: 13, marginTop: 8, lineHeight: 1.6 }}>
        {row('HLLC', read.a, '#f87171')}
        {row('fix ', read.b, '#60a5fa')}
        <div style={{ color: '#94a3b8' }}>Gresho vortex, first order, CFL 0.8, run to t = {T_END}. peak dp ignores the first 10 steps.</div>
      </div>
    </div>
  )
}
