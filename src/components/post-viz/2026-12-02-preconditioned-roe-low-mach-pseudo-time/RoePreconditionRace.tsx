'use client'

import { useEffect, useRef, useState } from 'react'

const W = 680
const H = 440
const G = 1.4
const TOL = 1e-6
const ITMAX = 40000
const MS = [0.3, 0.1, 0.03, 0.01, 0.003]
const COL = { plain: '#f87171', pre: '#60a5fa' }
type M3 = number[]

function mul(a: M3, b: M3): M3 {
  const r = new Array(9).fill(0)
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) {
    let s = 0
    for (let k = 0; k < 3; k++) s += a[3 * i + k] * b[3 * k + j]
    r[3 * i + j] = s
  }
  return r
}

function beta2(p: number, u: number, r: number, on: boolean, Mref: number) {
  if (!on) return 1
  return Math.min(1, Math.max((u * u * r) / (G * p), Mref * Mref))
}

// eigenvalues of P*A and spectral projectors (Sylvester), W = (p, u, rho)
function split(p: number, u: number, r: number, b2: number) {
  const c2 = (G * p) / r
  const A = [u, r * c2, 0, 1 / r, u, 0, 0, r, u]
  const PA = A.slice()
  for (let j = 0; j < 3; j++) PA[j] *= b2
  const Vd = 0.5 * (1 + b2) * u
  const D = Math.sqrt(Vd * Vd + b2 * (c2 - u * u))
  const lam = [Vd + D, Vd - D, u]
  const P: M3[] = []
  for (let k = 0; k < 3; k++) {
    let T: M3 = [1, 0, 0, 0, 1, 0, 0, 0, 1]
    for (let j = 0; j < 3; j++) {
      if (j === k) continue
      const d = lam[k] - lam[j]
      const B = PA.map((v, idx) => (v - (idx % 4 === 0 ? lam[j] : 0)) / d)
      T = mul(T, B)
    }
    P.push(T)
  }
  return { A, lam, P }
}

type Run = { W: Float64Array; it: number; r0: number; res: number; hist: number[]; done: number; blew: boolean }
type Cfg = { M: number; N: number; cfl: number }

function init(c: Cfg): Run {
  const W = new Float64Array(3 * c.N)
  for (let i = 0; i < c.N; i++) {
    const x = (i + 0.5) / c.N
    const b = Math.exp(-(((x - 0.5) / 0.08) ** 2))
    W[3 * i] = (1 / G) * (1 + 0.5 * c.M * c.M * b)
    W[3 * i + 1] = c.M
    W[3 * i + 2] = 1 + 0.2 * b
  }
  return { W, it: 0, r0: 0, res: 1, hist: [], done: -1, blew: false }
}

// one explicit pseudo-time iteration of the Roe flux-difference splitting
function iterate(run: Run, c: Cfg, pre: boolean) {
  if (run.done >= 0 || run.blew || run.it >= ITMAX) return
  const { N, M, cfl } = c
  const dx = 1 / N
  const Winf = [1 / G, M, 1]
  const Wg = new Float64Array(3 * (N + 2))
  Wg.set(run.W, 3)
  for (const side of [0, 1]) {
    const ci = side === 0 ? 0 : N - 1
    const wb = [run.W[3 * ci], run.W[3 * ci + 1], run.W[3 * ci + 2]]
    const s = split(wb[0], wb[1], wb[2], beta2(wb[0], wb[1], wb[2], pre, M))
    const g = wb.slice()
    for (let k = 0; k < 3; k++) {
      const incoming = side === 0 ? s.lam[k] > 0 : s.lam[k] < 0
      if (!incoming) continue
      for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) g[i] += s.P[k][3 * i + j] * (Winf[j] - wb[j])
    }
    const o = side === 0 ? 0 : 3 * (N + 1)
    Wg[o] = g[0]; Wg[o + 1] = g[1]; Wg[o + 2] = g[2]
  }
  const Ap = new Float64Array(3 * (N + 1))
  const Am = new Float64Array(3 * (N + 1))
  const lmax = new Float64Array(N + 1)
  for (let f = 0; f <= N; f++) {
    const pf = 0.5 * (Wg[3 * f] + Wg[3 * f + 3])
    const uf = 0.5 * (Wg[3 * f + 1] + Wg[3 * f + 4])
    const rf = 0.5 * (Wg[3 * f + 2] + Wg[3 * f + 5])
    const b2 = beta2(pf, uf, rf, pre, M)
    const s = split(pf, uf, rf, b2)
    const abs = new Array(9).fill(0)
    for (let k = 0; k < 3; k++) for (let q = 0; q < 9; q++) abs[q] += Math.abs(s.lam[k]) * s.P[k][q]
    for (let j = 0; j < 3; j++) abs[j] /= b2
    const dW = [Wg[3 * f + 3] - Wg[3 * f], Wg[3 * f + 4] - Wg[3 * f + 1], Wg[3 * f + 5] - Wg[3 * f + 2]]
    for (let i = 0; i < 3; i++) {
      let a = 0, d = 0
      for (let j = 0; j < 3; j++) { a += s.A[3 * i + j] * dW[j]; d += abs[3 * i + j] * dW[j] }
      Ap[3 * f + i] = 0.5 * (a + d)
      Am[3 * f + i] = 0.5 * (a - d)
    }
    lmax[f] = Math.max(...s.lam.map(Math.abs))
  }
  let ss = 0
  const R = new Float64Array(3 * N)
  for (let i = 0; i < N; i++) for (let q = 0; q < 3; q++) {
    const v = (Ap[3 * i + q] + Am[3 * (i + 1) + q]) / dx
    R[3 * i + q] = v
    ss += v * v
  }
  const res = Math.sqrt(ss / (3 * N))
  run.it++
  if (!isFinite(res)) { run.blew = true; return }
  if (run.r0 === 0) run.r0 = res
  run.res = res / run.r0
  run.hist.push(Math.log10(run.res))
  if (run.res < TOL) { run.done = run.it; return }
  for (let i = 0; i < N; i++) {
    const dtau = (cfl * dx) / Math.max(lmax[i], lmax[i + 1])
    const w = 3 * i
    const b2 = beta2(run.W[w], run.W[w + 1], run.W[w + 2], pre, M)
    run.W[w] -= dtau * b2 * R[w]
    run.W[w + 1] -= dtau * R[w + 1]
    run.W[w + 2] -= dtau * R[w + 2]
  }
}

export function RoePreconditionRace() {
  const cvRef = useRef<HTMLCanvasElement>(null)
  const [mi, setMi] = useState(3)
  const [N, setN] = useState(50)
  const [cfl, setCfl] = useState(0.8)
  const [speed, setSpeed] = useState(40)
  const [playing, setPlaying] = useState(false)
  const [, setTick] = useState(0)
  const cfg = useRef<Cfg>({ M: MS[3], N: 50, cfl: 0.8 })
  const runs = useRef({ plain: init(cfg.current), pre: init(cfg.current) })
  const ctl = useRef({ playing: false, speed: 40 })
  ctl.current = { playing, speed }

  const reset = (c: Partial<Cfg> = {}) => {
    cfg.current = { ...cfg.current, ...c }
    runs.current = { plain: init(cfg.current), pre: init(cfg.current) }
    draw()
    setTick((v) => v + 1)
  }

  const advance = (n: number) => {
    for (let k = 0; k < n; k++) {
      iterate(runs.current.plain, cfg.current, false)
      iterate(runs.current.pre, cfg.current, true)
    }
  }

  const draw = () => {
    const cv = cvRef.current
    if (!cv) return
    const g = cv.getContext('2d')!
    const { plain, pre } = runs.current
    const c = cfg.current
    g.fillStyle = '#0b1220'
    g.fillRect(0, 0, W, H)
    g.font = '12px sans-serif'
    // top: density profiles
    const L = 50, R = W - 20, T1 = 30, B1 = 170
    g.strokeStyle = '#475569'
    g.strokeRect(L, T1, R - L, B1 - T1)
    g.fillStyle = '#94a3b8'
    g.fillText('ρ(x) − 1   (the density bump must be flushed out of the duct)', L, T1 - 10)
    g.fillText('0.2', L - 26, T1 + 6)
    g.fillText('0', L - 14, B1)
    g.fillText('x →', R - 24, B1 + 14)
    for (const [key, run] of [['plain', plain], ['pre', pre]] as const) {
      g.strokeStyle = COL[key]
      g.lineWidth = 2
      g.beginPath()
      for (let i = 0; i < c.N; i++) {
        const x = L + ((i + 0.5) / c.N) * (R - L)
        const v = Math.max(-0.02, Math.min(0.22, run.W[3 * i + 2] - 1))
        const y = B1 - (v / 0.2) * (B1 - T1 - 10)
        if (i === 0) g.moveTo(x, y); else g.lineTo(x, y)
      }
      g.stroke()
    }
    g.lineWidth = 1
    // bottom: residual history
    const T2 = 210, B2 = H - 70
    g.strokeStyle = '#475569'
    g.strokeRect(L, T2, R - L, B2 - T2)
    const itAxis = Math.max(500, plain.it, pre.it)
    g.fillStyle = '#94a3b8'
    g.fillText('log₁₀(residual / initial) vs pseudo-time iteration', L, T2 - 10)
    for (let e = 0; e >= -6; e -= 2) {
      const y = T2 + (-e / 7) * (B2 - T2)
      g.fillText(`${e}`, L - 22, y + 4)
      g.strokeStyle = '#1e293b'
      g.beginPath(); g.moveTo(L, y); g.lineTo(R, y); g.stroke()
    }
    g.fillText(`${itAxis}`, R - 40, B2 + 14)
    g.fillText('0', L, B2 + 14)
    for (const [key, run] of [['plain', plain], ['pre', pre]] as const) {
      g.strokeStyle = COL[key]
      g.lineWidth = 2
      g.beginPath()
      const h = run.hist
      const stride = Math.max(1, Math.floor(h.length / 600))
      for (let i = 0; i < h.length; i += stride) {
        const x = L + ((i + 1) / itAxis) * (R - L)
        const y = T2 + (Math.min(7, Math.max(0, -h[i])) / 7) * (B2 - T2)
        if (i === 0) g.moveTo(x, y); else g.lineTo(x, y)
      }
      g.stroke()
    }
    g.lineWidth = 1
    // readouts
    const line = (key: 'plain' | 'pre', run: Run, y: number, label: string) => {
      g.fillStyle = COL[key]
      g.fillRect(L, y - 10, 12, 12)
      g.fillStyle = '#e2e8f0'
      g.font = '14px sans-serif'
      const status = run.blew ? 'diverged' : run.done >= 0 ? `converged at ${run.done}` : `iteration ${run.it}`
      g.fillText(`${label}: ${status}   residual ${run.res.toExponential(2)}`, L + 18, y)
    }
    line('plain', plain, H - 38, 'Roe (plain)')
    line('pre', pre, H - 16, 'Roe + preconditioning')
    if (plain.done > 0 && pre.done > 0) {
      g.fillStyle = '#a3e635'
      g.fillText(`speedup ${(plain.done / pre.done).toFixed(1)}x`, R - 120, H - 16)
    }
  }

  useEffect(() => {
    let raf = 0
    let f = 0
    const loop = () => {
      if (ctl.current.playing) {
        advance(ctl.current.speed)
        draw()
        if (++f % 12 === 0) setTick((v) => v + 1)
        const { plain, pre } = runs.current
        const fin = (r: Run) => r.done >= 0 || r.blew || r.it >= ITMAX
        if (fin(plain) && fin(pre)) { setPlaying(false); setTick((v) => v + 1) }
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
          Mach M: {MS[mi]}
          <input type="range" min={0} max={MS.length - 1} step={1} value={mi} onChange={(e) => { const v = Number(e.target.value); setMi(v); setPlaying(false); reset({ M: MS[v] }) }} style={{ width: '100%' }} />
        </label>
        <label>
          Cells N: {N}
          <input type="range" min={20} max={100} step={10} value={N} onChange={(e) => { const v = Number(e.target.value); setN(v); setPlaying(false); reset({ N: v }) }} style={{ width: '100%' }} />
        </label>
        <label>
          CFL: {cfl.toFixed(2)}
          <input type="range" min={0.2} max={0.95} step={0.05} value={cfl} onChange={(e) => { const v = Number(e.target.value); setCfl(v); setPlaying(false); reset({ cfl: v }) }} style={{ width: '100%' }} />
        </label>
        <label>
          Iterations / frame: {speed}
          <input type="range" min={1} max={300} step={1} value={speed} onChange={(e) => setSpeed(Number(e.target.value))} style={{ width: '100%' }} />
        </label>
      </div>
      <div style={{ display: 'flex', gap: 8, marginTop: 8, flexWrap: 'wrap', alignItems: 'center' }}>
        <button onClick={() => setPlaying((v) => !v)}>{playing ? 'Pause' : 'Play'}</button>
        <button onClick={() => { advance(1); draw(); setTick((v) => v + 1) }}>Step</button>
        <button onClick={() => { setPlaying(false); reset() }}>Reset</button>
        <span style={{ fontSize: 13, color: '#94a3b8' }}>tolerance 1e-6 · default M = 0.01 should give ≈ 8045 vs 287</span>
      </div>
    </div>
  )
}
