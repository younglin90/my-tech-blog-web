'use client'
import { useEffect, useRef, useState } from 'react'

const W = 720
const H = 500
type Mode = 'cons1' | 'quasi1' | 'muscl_U' | 'muscl_V'
const MODES: Mode[] = ['cons1', 'quasi1', 'muscl_U', 'muscl_V']
const COL = ['#f472b6', '#38bdf8']

// U = [rho, rho*u, E, phi] (cons1 stores rho*phi in slot 3), phi = 1/(gamma-1)
type Run = { mode: Mode; U: Float64Array[]; hist: number[]; err: number; blown: boolean }

const minmod = (a: number, b: number) => (a * b > 0 ? (a > 0 ? Math.min(a, b) : Math.max(a, b)) : 0)

function toPrim(r: number, m: number, E: number, f: number) {
  const u = m / r
  return [r, u, (E - 0.5 * r * u * u) / f, f]
}

// HLLC face flux, same formulas as hllc_face() in the Python code
function hllc(WL: number[], WR: number[], F: number[]) {
  const [rL, uL, pL, fL] = WL, [rR, uR, pR, fR] = WR
  const cL = Math.sqrt((1 + 1 / fL) * pL / rL), cR = Math.sqrt((1 + 1 / fR) * pR / rR)
  const SL = Math.min(uL - cL, uR - cR), SR = Math.max(uL + cL, uR + cR)
  const Ss = (pR - pL + rL * uL * (SL - uL) - rR * uR * (SR - uR)) / (rL * (SL - uL) - rR * (SR - uR))
  const side = (r: number, u: number, p: number, f: number, S: number, star: boolean) => {
    const E = p * f + 0.5 * r * u * u
    F[0] = r * u; F[1] = r * u * u + p; F[2] = (E + p) * u; F[3] = u * f
    if (!star) return u
    const k = (S - u) / (S - Ss)
    const Us = [r * k, r * k * Ss, r * k * (E / r + (Ss - u) * (Ss + p / (r * (S - u)))), f * k]
    const U0 = [r, r * u, E, f]
    for (let q = 0; q < 4; q++) F[q] += S * (Us[q] - U0[q])
    return u + S * (k - 1)
  }
  let uf
  if (SL >= 0) uf = side(rL, uL, pL, fL, SL, false)
  else if (Ss >= 0) uf = side(rL, uL, pL, fL, SL, true)
  else if (SR > 0) uf = side(rR, uR, pR, fR, SR, true)
  else uf = side(rR, uR, pR, fR, SR, false)
  return { uf, smax: Math.max(Math.abs(SL), Math.abs(SR)) }
}

function rhs(U: Float64Array[], dx: number, mode: Mode, R: Float64Array[]) {
  const N = U[0].length
  const Wc: number[][] = []
  for (let i = 0; i < N; i++) {
    const w = toPrim(U[0][i], U[1][i], U[2][i], mode === 'cons1' ? U[3][i] / U[0][i] : U[3][i])
    if (mode === 'cons1') w[2] = (U[2][i] - 0.5 * U[1][i] * U[1][i] / U[0][i]) / w[3]
    Wc.push(w)
  }
  const Fx: number[][] = [], uf = new Float64Array(N)
  let smax = 0
  const F = [0, 0, 0, 0]
  for (let i = 0; i < N; i++) {
    const j = (i + 1) % N
    let WL: number[], WR: number[]
    if (mode === 'muscl_U' || mode === 'muscl_V') {
      const h = (k: number, q: number) => (mode === 'muscl_U' ? U[q][(k + N) % N] : Wc[(k + N) % N][q])
      const QL = [0, 0, 0, 0], QR = [0, 0, 0, 0]
      for (let q = 0; q < 4; q++) {
        const si = minmod(h(i, q) - h(i - 1, q), h(i + 1, q) - h(i, q))
        const sj = minmod(h(j, q) - h(j - 1, q), h(j + 1, q) - h(j, q))
        QL[q] = h(i, q) + 0.5 * si; QR[q] = h(j, q) - 0.5 * sj
      }
      WL = mode === 'muscl_U' ? toPrim(QL[0], QL[1], QL[2], QL[3]) : QL
      WR = mode === 'muscl_U' ? toPrim(QR[0], QR[1], QR[2], QR[3]) : QR
    } else { WL = Wc[i]; WR = Wc[j] }
    const r = hllc(WL, WR, F)
    if (mode === 'cons1') F[3] = F[0] * (F[0] >= 0 ? WL[3] : WR[3])
    Fx.push([F[0], F[1], F[2], F[3]]); uf[i] = r.uf
    smax = Math.max(smax, r.smax)
  }
  for (let i = 0; i < N; i++) {
    const m = (i - 1 + N) % N
    for (let q = 0; q < 4; q++) R[q][i] = -(Fx[i][q] - Fx[m][q]) / dx
    if (mode !== 'cons1') R[3][i] += Wc[i][3] * (uf[i] - uf[m]) / dx
  }
  return smax
}

function pErr(run: Run) {
  const U = run.U, N = U[0].length
  let e = 0
  const p = new Float64Array(N)
  for (let i = 0; i < N; i++) {
    const f = run.mode === 'cons1' ? U[3][i] / U[0][i] : U[3][i]
    p[i] = (U[2][i] - 0.5 * U[1][i] * U[1][i] / U[0][i]) / f
    e = Math.max(e, Math.abs(p[i] - 1))
  }
  return { e, p }
}

export function HllcReconstructionRace() {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [modeA, setModeA] = useState<Mode>('muscl_U')
  const [modeB, setModeB] = useState<Mode>('muscl_V')
  const [ratio, setRatio] = useState(10)
  const [amp, setAmp] = useState(0.3)
  const [g2, setG2] = useState(1.67)
  const [N, setN] = useState(100)
  const [cfl, setCfl] = useState(0.5)
  const [playing, setPlaying] = useState(false)
  const [read, setRead] = useState({ t: 0, step: 0, e: [0, 0] })
  const sim = useRef<{ runs: Run[]; t: number; step: number; dx: number; R: Float64Array[]; U1: Float64Array[] }>(null as never)

  const reset = () => {
    const dx = 1 / N
    const mk = (mode: Mode): Run => {
      const U = [0, 1, 2, 3].map(() => new Float64Array(N))
      for (let i = 0; i < N; i++) {
        const x = (i + 0.5) * dx
        const inside = x > 0.25 && x < 0.75
        const rho = (inside ? ratio : 1) * (1 + amp * Math.sin(6 * Math.PI * x))
        const phi = inside ? 1 / (g2 - 1) : 1 / 0.4
        U[0][i] = rho; U[1][i] = rho; U[2][i] = phi + 0.5 * rho; U[3][i] = mode === 'cons1' ? rho * phi : phi
      }
      return { mode, U, hist: [], err: 0, blown: false }
    }
    sim.current = {
      runs: [mk(modeA), mk(modeB)], t: 0, step: 0, dx,
      R: [0, 1, 2, 3].map(() => new Float64Array(N)), U1: [0, 1, 2, 3].map(() => new Float64Array(N)),
    }
  }
  if (!sim.current) reset()

  const advance = () => {
    const s = sim.current
    if (s.t >= 1 - 1e-12) return
    // common dt: smallest CFL step of the two runs (Python uses per-run dt; differences are tiny)
    let smax = 0
    for (const run of s.runs) if (!run.blown) smax = Math.max(smax, rhs(run.U, s.dx, run.mode, s.R))
    const dt = Math.min(cfl * s.dx / smax, 1 - s.t)
    for (const run of s.runs) {
      if (run.blown) continue
      const U = run.U, R = s.R, U1 = s.U1
      rhs(U, s.dx, run.mode, R)
      for (let q = 0; q < 4; q++) for (let i = 0; i < N; i++) U1[q][i] = U[q][i] + dt * R[q][i]
      if (run.mode === 'muscl_U' || run.mode === 'muscl_V') {
        rhs(U1, s.dx, run.mode, R)
        for (let q = 0; q < 4; q++) for (let i = 0; i < N; i++) U[q][i] = 0.5 * (U[q][i] + U1[q][i] + dt * R[q][i])
      } else for (let q = 0; q < 4; q++) U[q].set(U1[q])
      const { e } = pErr(run)
      run.err = e
      if (!isFinite(e) || e > 1e3) run.blown = true
      run.hist.push(Math.max(e, 1e-16))
    }
    s.t += dt; s.step++
  }

  const draw = () => {
    const c = canvasRef.current
    if (!c) return
    const ctx = c.getContext('2d')!
    const s = sim.current
    ctx.fillStyle = '#0f172a'; ctx.fillRect(0, 0, W, H)
    ctx.font = '12px sans-serif'
    // panel 1: pressure deviation profile (symlog-ish: sign * log10)
    const x0 = 70, x1 = W - 20, y0 = 30, y1 = 230
    ctx.strokeStyle = '#334155'; ctx.strokeRect(x0, y0, x1 - x0, y1 - y0)
    ctx.fillStyle = '#cbd5e1'; ctx.fillText(`p(x) - 1   (t = ${s.t.toFixed(3)})`, x0, y0 - 10)
    let amax = 1e-14
    const ps = s.runs.map((r) => pErr(r).p)
    ps.forEach((p) => p.forEach((v) => { if (isFinite(v)) amax = Math.max(amax, Math.abs(v - 1)) }))
    const lim = amax * 1.2
    const Y = (v: number) => (y0 + y1) / 2 - (Math.max(-lim, Math.min(lim, v)) / lim) * ((y1 - y0) / 2)
    ctx.fillStyle = '#94a3b8'
    ctx.fillText(`+${lim.toExponential(1)}`, 4, y0 + 10); ctx.fillText('0', 50, (y0 + y1) / 2 + 4); ctx.fillText(`-${lim.toExponential(1)}`, 4, y1)
    ctx.setLineDash([4, 4]); ctx.strokeStyle = '#475569'
    ctx.beginPath(); ctx.moveTo(x0, (y0 + y1) / 2); ctx.lineTo(x1, (y0 + y1) / 2); ctx.stroke(); ctx.setLineDash([])
    // density ghost (run B, normalized)
    const U0 = s.runs[1].U[0]
    let rmax = 0; U0.forEach((v) => { rmax = Math.max(rmax, v) })
    ctx.strokeStyle = 'rgba(148,163,184,0.35)'; ctx.beginPath()
    for (let i = 0; i < N; i++) { const X = x0 + ((i + 0.5) / N) * (x1 - x0), Yy = y1 - (U0[i] / rmax) * (y1 - y0); if (i === 0) ctx.moveTo(X, Yy); else ctx.lineTo(X, Yy) }
    ctx.stroke()
    ps.forEach((p, k) => {
      ctx.strokeStyle = COL[k]; ctx.lineWidth = 2; ctx.beginPath()
      for (let i = 0; i < N; i++) { const X = x0 + ((i + 0.5) / N) * (x1 - x0); const v = isFinite(p[i]) ? p[i] - 1 : 0; if (i === 0) ctx.moveTo(X, Y(v)); else ctx.lineTo(X, Y(v)) }
      ctx.stroke(); ctx.lineWidth = 1
    })
    ctx.fillStyle = '#94a3b8'; ctx.fillText('grey: density of right run (scaled)   x: 0 → 1', x0 + 6, y1 - 6)
    // panel 2: max|p-1| history, log scale
    const hy0 = 280, hy1 = H - 30
    ctx.strokeStyle = '#334155'; ctx.strokeRect(x0, hy0, x1 - x0, hy1 - hy0)
    ctx.fillStyle = '#cbd5e1'; ctx.fillText('max|p - 1| vs time (log10)', x0, hy0 - 10)
    const LY = (v: number) => { const l = Math.log10(Math.max(v, 1e-16)); return hy1 - ((l + 16) / 18) * (hy1 - hy0) }
    ctx.fillStyle = '#94a3b8'
    for (const e of [-16, -12, -8, -4, 0, 2]) ctx.fillText(`1e${e}`, 20, LY(10 ** e) + 4)
    const totalSteps = Math.max(s.step, 1) / Math.max(s.t, 1e-9)
    s.runs.forEach((r, k) => {
      ctx.strokeStyle = COL[k]; ctx.lineWidth = 2; ctx.beginPath()
      r.hist.forEach((v, i) => { const X = x0 + ((i + 1) / totalSteps) * (x1 - x0); if (i === 0) ctx.moveTo(X, LY(v)); else ctx.lineTo(X, LY(v)) })
      ctx.stroke(); ctx.lineWidth = 1
    })
    ctx.fillStyle = '#94a3b8'; ctx.fillText('t = 0', x0, H - 12); ctx.fillText('t = 1 (one period)', x1 - 110, H - 12)
  }

  const snapshot = () => {
    const s = sim.current
    setRead({ t: s.t, step: s.step, e: s.runs.map((r) => r.err) })
  }

  useEffect(() => { setPlaying(false); reset(); draw(); snapshot() }, [modeA, modeB, ratio, amp, g2, N, cfl]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!playing) return
    let raf = 0, frame = 0
    const loop = () => {
      frame++
      const per = N > 150 ? 2 : 4
      for (let k = 0; k < per; k++) advance()
      draw()
      if (frame % 12 === 0) snapshot()
      if (sim.current.t >= 1 - 1e-12) { snapshot(); setPlaying(false); return }
      raf = requestAnimationFrame(loop)
    }
    raf = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(raf)
  }, [playing, N]) // eslint-disable-line react-hooks/exhaustive-deps

  const sel = (v: Mode, set: (m: Mode) => void, col: string) => (
    <select value={v} onChange={(e) => set(e.target.value as Mode)} className="rounded bg-slate-800 px-2 py-1" style={{ color: col }}>
      {MODES.map((m) => <option key={m} value={m}>{m}</option>)}
    </select>
  )

  return (
    <div className="my-6 rounded-lg border border-slate-700 bg-slate-900 p-3 text-sm text-slate-200">
      <canvas ref={canvasRef} width={W} height={H} className="w-full rounded" />
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <span>left run {sel(modeA, setModeA, COL[0])}</span>
        <span>right run {sel(modeB, setModeB, COL[1])}</span>
      </div>
      <div className="mt-3 grid gap-2 sm:grid-cols-3">
        <label className="flex items-center gap-2">rho ratio
          <input type="range" min={1} max={100} step={1} value={ratio} onChange={(e) => setRatio(+e.target.value)} className="flex-1" />
          <span className="w-10 font-mono">{ratio}</span></label>
        <label className="flex items-center gap-2">amp
          <input type="range" min={0} max={0.5} step={0.05} value={amp} onChange={(e) => setAmp(+e.target.value)} className="flex-1" />
          <span className="w-10 font-mono">{amp.toFixed(2)}</span></label>
        <label className="flex items-center gap-2">gamma2
          <input type="range" min={1.4} max={3} step={0.01} value={g2} onChange={(e) => setG2(+e.target.value)} className="flex-1" />
          <span className="w-10 font-mono">{g2.toFixed(2)}</span></label>
        <label className="flex items-center gap-2">N
          <input type="range" min={50} max={200} step={10} value={N} onChange={(e) => setN(+e.target.value)} className="flex-1" />
          <span className="w-10 font-mono">{N}</span></label>
        <label className="flex items-center gap-2">CFL
          <input type="range" min={0.1} max={0.9} step={0.05} value={cfl} onChange={(e) => setCfl(+e.target.value)} className="flex-1" />
          <span className="w-10 font-mono">{cfl.toFixed(2)}</span></label>
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        <button onClick={() => setPlaying((v) => !v)} className="rounded bg-sky-600 px-3 py-1">{playing ? 'Pause' : 'Play'}</button>
        <button onClick={() => { setPlaying(false); advance(); draw(); snapshot() }} className="rounded bg-slate-700 px-3 py-1">Step</button>
        <button onClick={() => { setPlaying(false); reset(); draw(); snapshot() }} className="rounded bg-slate-700 px-3 py-1">Reset</button>
      </div>
      <div className="mt-3 grid gap-x-4 font-mono text-xs sm:grid-cols-3">
        <span>t {read.t.toFixed(3)} · step {read.step}</span>
        <span style={{ color: COL[0] }}>{modeA}: max|p-1| {read.e[0].toExponential(2)}</span>
        <span style={{ color: COL[1] }}>{modeB}: max|p-1| {read.e[1].toExponential(2)}</span>
      </div>
    </div>
  )
}
