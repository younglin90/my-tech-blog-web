'use client'

import { useEffect, useRef, useState } from 'react'

const W = 680
const H = 420
const TOL = 1e-6
const ITMAX = 60000
const RES = [100, 10, 1, 0.3, 0.1, 0.03, 0.01]
const MACHS = [0.2, 0.1, 0.05, 0.02, 0.01]
const NAMES = ['β = c', 'β = U', 'β = min(c, max(U, ν/Δx))']
const COL = ['#f87171', '#34d399', '#60a5fa']

type Case = {
  beta: number; Mm: number[]; Ab: number[]; dtau: number
  q: Float64Array[]; it: number; r0: number; hist: number[]; done: boolean
}

function makeCase(beta: number, N: number, U: number, nu: number, cfl: number): Case {
  const dx = 1 / N
  const a = beta * beta * U, b = beta * beta, cc = 1, d = U
  const disc = Math.sqrt((a - d) * (a - d) + 4 * b * cc)
  const lp = (a + d + disc) / 2, lm = (a + d - disc) / 2
  const ap = Math.abs(lp), am = Math.abs(lm), k = 1 / (lp - lm)
  const Ab = [(ap * (a - lm) - am * (a - lp)) * k, (ap - am) * b * k, (ap - am) * cc * k, (ap * (d - lm) - am * (d - lp)) * k]
  const lamMax = Math.max(ap, am, U)
  const dtau = cfl / (lamMax / dx + (2 * nu) / (dx * dx))
  return { beta, Mm: [a, b, cc, d], Ab, dtau, q: [0, 1, 2].map(() => new Float64Array(N)), it: 0, r0: 0, hist: [], done: false }
}

// one pseudo-time iteration, identical to pseudo_march in the post
function iterate(cs: Case, N: number, U: number, nu: number, src: Float64Array) {
  if (cs.done) return
  const dx = 1 / N
  const [p, u, T] = cs.q
  const [a, b, cc, d] = cs.Mm
  const Ab = cs.Ab
  const Rp = new Float64Array(N), Ru = new Float64Array(N), RT = new Float64Array(N)
  let ss = 0
  for (let i = 0; i < N; i++) {
    const pl = i > 0 ? p[i - 1] : 0, pr = i < N - 1 ? p[i + 1] : 0
    const ul = i > 0 ? u[i - 1] : 0, ur = i < N - 1 ? u[i + 1] : 0
    const Tl = i > 0 ? T[i - 1] : 0, Tr = i < N - 1 ? T[i + 1] : 0
    const dp1 = (pr - pl) / (2 * dx), du1 = (ur - ul) / (2 * dx), dT1 = (Tr - Tl) / (2 * dx)
    const dp2 = (pr - 2 * p[i] + pl) / (dx * dx), du2 = (ur - 2 * u[i] + ul) / (dx * dx), dT2 = (Tr - 2 * T[i] + Tl) / (dx * dx)
    Rp[i] = -(a * dp1 + b * du1) + 0.5 * dx * (Ab[0] * dp2 + Ab[1] * du2)
    Ru[i] = -(cc * dp1 + d * du1) + 0.5 * dx * (Ab[2] * dp2 + Ab[3] * du2) + nu * du2 + src[i]
    RT[i] = -U * dT1 + 0.5 * dx * U * dT2 + nu * dT2 + src[i]
    ss += Rp[i] * Rp[i] + Ru[i] * Ru[i] + RT[i] * RT[i]
  }
  cs.it++
  const r = Math.sqrt(ss / (3 * N))
  if (!cs.r0) cs.r0 = r
  const rel = r / cs.r0
  if (cs.it % 20 === 1 || rel < TOL) cs.hist.push(rel)
  if (rel < TOL || cs.it >= ITMAX) { cs.done = true; return }
  for (let i = 0; i < N; i++) { p[i] += cs.dtau * Rp[i]; u[i] += cs.dtau * Ru[i]; T[i] += cs.dtau * RT[i] }
}

export function CellReynoldsCutoffRace() {
  const cv = useRef<HTMLCanvasElement>(null)
  const [ri, setRi] = useState(0)
  const [mi, setMi] = useState(2)
  const [N, setN] = useState(40)
  const [cfl, setCfl] = useState(0.8)
  const [speed, setSpeed] = useState(40)
  const [playing, setPlaying] = useState(false)
  const [tick, setTick] = useState(0)
  const sim = useRef<{ cases: Case[]; src: Float64Array; U: number; nu: number; N: number } | null>(null)

  const reset = (o: { ri?: number; mi?: number; N?: number; cfl?: number } = {}) => {
    const n = o.N ?? N, U = MACHS[o.mi ?? mi], re = RES[o.ri ?? ri], cf = o.cfl ?? cfl
    const dx = 1 / n, nu = (U * dx) / re
    const src = new Float64Array(n)
    for (let i = 0; i < n; i++) { const x = (i + 0.5) * dx; src[i] = Math.exp(-(((x - 0.3) / 0.08) ** 2)) }
    const betas = [1, U, Math.min(1, Math.max(U, nu / dx))]
    sim.current = { cases: betas.map((bt) => makeCase(bt, n, U, nu, cf)), src, U, nu, N: n }
    draw(); setTick((v) => v + 1)
  }

  const advance = (k: number) => {
    const s = sim.current
    if (!s) return
    for (let j = 0; j < k; j++) for (const cs of s.cases) iterate(cs, s.N, s.U, s.nu, s.src)
  }

  const draw = () => {
    const c = cv.current, s = sim.current
    if (!c || !s) return
    const g = c.getContext('2d')
    if (!g) return
    g.fillStyle = '#0f172a'; g.fillRect(0, 0, W, H)
    g.font = '12px sans-serif'
    // top: temperature profile T(x) for each case
    const px0 = 50, px1 = 650, py0 = 170, py1 = 30
    g.strokeStyle = '#475569'; g.strokeRect(px0, py1, px1 - px0, py0 - py1)
    g.fillStyle = '#94a3b8'; g.fillText('T(x) during pseudo-time march (source at x = 0.3, flow →)', px0, py1 - 10)
    let tmax = 1e-9
    for (const cs of s.cases) for (const v of cs.q[2]) tmax = Math.max(tmax, Math.abs(v))
    s.cases.forEach((cs, k) => {
      g.strokeStyle = COL[k]; g.lineWidth = k === 2 ? 3 : 2; g.setLineDash(k === 2 ? [6, 4] : [])
      g.beginPath()
      for (let i = 0; i < s.N; i++) {
        const X = px0 + ((i + 0.5) / s.N) * (px1 - px0), Y = py0 - (cs.q[2][i] / tmax) * (py0 - py1) * 0.9
        i ? g.lineTo(X, Y) : g.moveTo(X, Y)
      }
      g.stroke()
    })
    g.setLineDash([]); g.lineWidth = 1
    // bottom: residual history
    const hx0 = 50, hx1 = 650, hy0 = 390, hy1 = 210
    g.strokeStyle = '#475569'; g.strokeRect(hx0, hy1, hx1 - hx0, hy0 - hy1)
    let itmax = 500
    for (const cs of s.cases) itmax = Math.max(itmax, cs.it)
    g.fillStyle = '#94a3b8'
    g.fillText('log10 residual / residual₀', hx0, hy1 - 6)
    g.fillText(`iteration (0 … ${itmax})`, hx1 - 120, hy0 + 18)
    for (let e = 0; e >= -6; e -= 2) { const y = hy1 + (-e / 6.5) * (hy0 - hy1); g.fillText(`${e}`, hx0 - 22, y + 4) }
    s.cases.forEach((cs, k) => {
      g.strokeStyle = COL[k]; g.lineWidth = 2; g.beginPath()
      cs.hist.forEach((r, i) => {
        const it = Math.min(cs.it, i * 20 + 1)
        const X = hx0 + (it / itmax) * (hx1 - hx0)
        const Y = hy1 + (Math.min(6.5, -Math.log10(Math.max(r, 1e-7))) / 6.5) * (hy0 - hy1)
        i ? g.lineTo(X, Y) : g.moveTo(X, Y)
      })
      g.stroke()
    })
    g.lineWidth = 1
  }

  useEffect(() => { reset() // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    if (!playing) return
    let raf = 0, fr = 0
    const loop = () => {
      advance(speed); draw()
      if (fr++ % 12 === 0) setTick((v) => v + 1)
      if (sim.current?.cases.every((c) => c.done)) { setPlaying(false); setTick((v) => v + 1); return }
      raf = requestAnimationFrame(loop)
    }
    raf = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(raf)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playing, speed])

  void tick
  const s = sim.current
  const lab: React.CSSProperties = { fontSize: 13, display: 'flex', flexDirection: 'column', gap: 4, flex: '1 1 140px' }
  return (
    <div style={{ background: '#0b1220', borderRadius: 12, padding: 12, color: '#e2e8f0', margin: '1.5rem 0' }}>
      <canvas ref={cv} width={W} height={H} style={{ width: '100%', height: 'auto', display: 'block' }} />
      <div style={{ display: 'flex', flexDirection: 'column', gap: 2, fontSize: 13, marginTop: 6, fontFamily: 'monospace' }}>
        {s?.cases.map((cs, k) => (
          <span key={k} style={{ color: COL[k] }}>
            {NAMES[k]}: β={cs.beta.toExponential(2)} · iter {cs.it}{cs.done ? (cs.it >= ITMAX ? '+ (not converged)' : ' ✓') : ''} · res {(cs.hist[cs.hist.length - 1] ?? 1).toExponential(1)}
          </span>
        ))}
      </div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, marginTop: 8 }}>
        <label style={lab}>Cell Re = {RES[ri]}
          <input type="range" min={0} max={RES.length - 1} value={ri} onChange={(e) => { const v = Number(e.target.value); setRi(v); setPlaying(false); reset({ ri: v }) }} />
        </label>
        <label style={lab}>Mach = {MACHS[mi]}
          <input type="range" min={0} max={MACHS.length - 1} value={mi} onChange={(e) => { const v = Number(e.target.value); setMi(v); setPlaying(false); reset({ mi: v }) }} />
        </label>
        <label style={lab}>Cells N = {N}
          <input type="range" min={20} max={80} step={10} value={N} onChange={(e) => { const v = Number(e.target.value); setN(v); setPlaying(false); reset({ N: v }) }} />
        </label>
        <label style={lab}>CFL = {cfl.toFixed(2)}
          <input type="range" min={0.2} max={0.95} step={0.05} value={cfl} onChange={(e) => { const v = Number(e.target.value); setCfl(v); setPlaying(false); reset({ cfl: v }) }} />
        </label>
        <label style={lab}>Iterations / frame = {speed}
          <input type="range" min={1} max={400} step={1} value={speed} onChange={(e) => setSpeed(Number(e.target.value))} />
        </label>
      </div>
      <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
        <button onClick={() => setPlaying((v) => !v)}>{playing ? 'Pause' : 'Play'}</button>
        <button onClick={() => { advance(1); draw(); setTick((v) => v + 1) }}>Step</button>
        <button onClick={() => { setPlaying(false); reset() }}>Reset</button>
      </div>
    </div>
  )
}
