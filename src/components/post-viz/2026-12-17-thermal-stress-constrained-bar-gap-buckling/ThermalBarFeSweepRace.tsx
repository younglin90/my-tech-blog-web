'use client'
import { useEffect, useRef, useState } from 'react'

const W = 720
const H = 420
const STEEL = { E: 200e9, a: 12e-6 }
const ALU = { E: 70e9, a: 23e-6 }
type Seg = { L: number; A: number; E: number; a: number }
type Shape = 'uniform' | 'linear' | 'parabola' | 'hotspot'

// Gaussian hotspot normalisation (same as the Python code: 200 midpoints)
let GBAR = 0
for (let i = 0; i < 200; i++) GBAR += Math.exp(-0.5 * (((i + 0.5) / 200 - 0.5) / 0.08) ** 2) / 200
// shape functions with mean 1 → dT(s) = meanDT * shape(s)
const SHAPES: Record<Shape, (s: number) => number> = {
  uniform: () => 1,
  linear: (s) => 2 * s,
  parabola: (s) => 1.5 * (1 - (2 * s - 1) ** 2),
  hotspot: (s) => 0.4 + (0.6 * Math.exp(-0.5 * ((s - 0.5) / 0.08) ** 2)) / GBAR,
}

function thomas(a: number[], b: number[], c: number[], d: number[]) {
  const n = b.length
  const cp = new Array(n).fill(0), dp = new Array(n).fill(0), x = new Array(n).fill(0)
  cp[0] = c[0] / b[0]; dp[0] = d[0] / b[0]
  for (let i = 1; i < n; i++) {
    const m = b[i] - a[i] * cp[i - 1]
    cp[i] = c[i] / m
    dp[i] = (d[i] - a[i] * dp[i - 1]) / m
  }
  x[n - 1] = dp[n - 1]
  for (let i = n - 2; i >= 0; i--) x[i] = dp[i] - cp[i] * x[i + 1]
  return x
}

// 1D linear FE bar, left end fixed, right wall at distance `gap`
function barThermalFe(segs: Seg[], dT: (s: number) => number, n: number, gap: number) {
  const L = segs.reduce((s, g) => s + g.L, 0)
  const h = L / n
  const k: number[] = [], eps: number[] = [], A: number[] = []
  for (let e = 0; e < n; e++) {
    const xm = (e + 0.5) * h
    let acc = 0, g = segs[segs.length - 1]
    for (const sg of segs) { acc += sg.L; if (xm < acc) { g = sg; break } }
    k.push((g.E * g.A) / h); eps.push(g.a * dT(xm / L)); A.push(g.A)
  }
  const f = new Array(n + 1).fill(0)
  for (let e = 0; e < n; e++) { const q = k[e] * h * eps[e]; f[e] -= q; f[e + 1] += q }
  const solve = (uEnd: number | null) => {
    const u = new Array(n + 1).fill(0)
    const m = uEnd === null ? n : n - 1 // unknowns: nodes 1..m
    const a = new Array(m).fill(0), b = new Array(m).fill(0), c = new Array(m).fill(0), d = new Array(m).fill(0)
    for (let i = 1; i <= m; i++) {
      b[i - 1] = k[i - 1] + (i < n ? k[i] : 0)
      if (i > 1) a[i - 1] = -k[i - 1]
      if (i < m) c[i - 1] = -k[i]
      d[i - 1] = f[i]
    }
    if (uEnd !== null) { d[m - 1] += k[n - 1] * uEnd; u[n] = uEnd }
    const sol = thomas(a, b, c, d)
    for (let i = 1; i <= m; i++) u[i] = sol[i - 1]
    return u
  }
  let u = solve(null)
  const contact = u[n] > gap
  if (contact) u = solve(gap)
  const sig: number[] = []
  let Nsum = 0
  for (let e = 0; e < n; e++) {
    const N = k[e] * (u[e + 1] - u[e] - h * eps[e])
    Nsum += N; sig.push(N / A[e])
  }
  return { R: -Nsum / n, sig, u, contact }
}

function exactR(segs: Seg[], meanDT: number, gap: number) {
  let free = 0, flex = 0
  for (const g of segs) { free += g.L * g.a * meanDT; flex += g.L / (g.E * g.A) }
  return Math.max(free - gap, 0) / flex
}

export function ThermalBarFeSweepRace() {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [shape, setShape] = useState<Shape>('linear')
  const [gapMm, setGapMm] = useState(0.2)
  const [nEl, setNEl] = useState(40)
  const [dTmax, setDTmax] = useState(80)
  const [playing, setPlaying] = useState(true)
  const [read, setRead] = useState({ dT: 0, rA: 0, sA: 0, uA: 0, rB: 0, sSt: 0, sAl: 0, contact: false, errB: 0 })
  const sim = useRef({ dT: 0, histA: [] as [number, number][], histB: [] as [number, number][], frame: 0 })
  const P = useRef({ shape, gapMm, nEl, dTmax })
  P.current = { shape, gapMm, nEl, dTmax }

  const segA: Seg[] = [{ L: 2.0, A: (Math.PI * 0.02 ** 2) / 4, ...STEEL }]
  const segB: Seg[] = [{ L: 0.6, A: 400e-6, ...STEEL }, { L: 0.4, A: 900e-6, ...ALU }]

  const compute = (dT: number) => {
    const p = P.current
    const fnA = (s: number) => dT * SHAPES[p.shape](s)
    const A = barThermalFe(segA, fnA, p.nEl, 0)
    const B = barThermalFe(segB, () => dT, p.nEl, p.gapMm * 1e-3)
    return { A, B, exB: exactR(segB, dT, p.gapMm * 1e-3) }
  }

  const stepOnce = () => {
    const s = sim.current
    if (s.dT >= P.current.dTmax) return
    s.dT = Math.min(s.dT + 0.5, P.current.dTmax)
    const r = compute(s.dT)
    s.histA.push([s.dT, r.A.R]); s.histB.push([s.dT, r.B.R])
  }
  const reset = () => { sim.current.dT = 0; sim.current.histA = [[0, 0]]; sim.current.histB = [[0, 0]] }

  const draw = () => {
    const cv = canvasRef.current
    const ctx = cv?.getContext('2d')
    if (!cv || !ctx) return
    const p = P.current
    const s = sim.current
    const r = compute(s.dT)
    ctx.fillStyle = '#0f172a'; ctx.fillRect(0, 0, W, H)
    ctx.font = '11px monospace'

    // panel 1: temperature + displacement of bar A
    const panel = (y0: number, y1: number, title: string, xs: number, data: number[], scale: number, unit: string, color: string, temp?: (s: number) => number) => {
      const x0 = 60, x1 = 340
      ctx.strokeStyle = '#475569'; ctx.strokeRect(x0, y0, x1 - x0, y1 - y0)
      ctx.fillStyle = '#cbd5e1'; ctx.fillText(title, x0, y0 - 6)
      const ym = (y0 + y1) / 2
      ctx.strokeStyle = '#334155'; ctx.beginPath(); ctx.moveTo(x0, ym); ctx.lineTo(x1, ym); ctx.stroke()
      if (temp) {
        ctx.strokeStyle = '#f97316'; ctx.beginPath()
        for (let i = 0; i <= 100; i++) { const t = temp(i / 100); const y = y1 - (t / 4) * (y1 - y0); i ? ctx.lineTo(x0 + (i / 100) * (x1 - x0), y) : ctx.moveTo(x0, y) }
        ctx.stroke()
      }
      ctx.strokeStyle = color; ctx.lineWidth = 2; ctx.beginPath()
      data.forEach((v, i) => { const x = x0 + (i / (data.length - 1)) * (x1 - x0); const y = ym - (v / scale) * (y1 - y0) / 2; i ? ctx.lineTo(x, y) : ctx.moveTo(x, y) })
      ctx.stroke(); ctx.lineWidth = 1
      ctx.fillStyle = '#94a3b8'; ctx.fillText(`±${scale} ${unit}`, x1 + 6, y0 + 10)
      void xs
    }
    panel(30, 140, `A: steel 2 m, ${p.shape} ΔT — u(x) [mm], orange = ΔT shape`, 0, r.A.u.map((v) => v * 1e3), 0.4, 'mm', '#38bdf8', SHAPES[p.shape])
    panel(185, 295, `B: steel 0.6 m + Al 0.4 m, gap ${p.gapMm.toFixed(2)} mm — σ(x) [MPa]`, 0, r.B.sig.map((v) => v / 1e6), 200, 'MPa', '#f472b6')
    ctx.fillStyle = '#94a3b8'
    ctx.fillText('x=0 (fixed)', 60, 152); ctx.fillText('x=L', 316, 152)
    ctx.fillText('steel | Al', 60 + 0.6 * 280 - 30, 307)

    // panel 3: reaction vs dT history
    const gx0 = 400, gx1 = 700, gy0 = 30, gy1 = 295
    const Rmax = Math.max(exactR(segB, p.dTmax, 0), segA[0].A * 200e9 * 12e-6 * p.dTmax) * 1.05
    const X = (t: number) => gx0 + (t / Math.max(p.dTmax, 1)) * (gx1 - gx0)
    const Y = (R: number) => gy1 - (R / Rmax) * (gy1 - gy0)
    ctx.strokeStyle = '#475569'; ctx.beginPath(); ctx.moveTo(gx0, gy0); ctx.lineTo(gx0, gy1); ctx.lineTo(gx1, gy1); ctx.stroke()
    ctx.fillStyle = '#cbd5e1'; ctx.fillText('wall reaction R [kN] vs mean ΔT [K]', gx0, gy0 - 6)
    ctx.fillStyle = '#94a3b8'
    for (let k = 0; k <= 4; k++) { ctx.fillText(`${((Rmax * k) / 4 / 1e3).toFixed(0)}`, gx0 - 28, Y((Rmax * k) / 4) + 4); ctx.fillText(`${((p.dTmax * k) / 4).toFixed(0)}`, X((p.dTmax * k) / 4) - 8, gy1 + 14) }
    // exact dashed
    ctx.setLineDash([4, 4]); ctx.strokeStyle = '#64748b'
    ctx.beginPath(); ctx.moveTo(X(0), Y(0)); ctx.lineTo(X(p.dTmax), Y(segA[0].A * 200e9 * 12e-6 * p.dTmax)); ctx.stroke()
    ctx.beginPath()
    for (let i = 0; i <= 100; i++) { const t = (i / 100) * p.dTmax; const y = Y(exactR(segB, t, p.gapMm * 1e-3)); i ? ctx.lineTo(X(t), y) : ctx.moveTo(X(t), y) }
    ctx.stroke(); ctx.setLineDash([])
    for (const [h, col] of [[s.histA, '#38bdf8'], [s.histB, '#f472b6']] as const) {
      ctx.strokeStyle = col; ctx.lineWidth = 2; ctx.beginPath()
      h.forEach(([t, R], i) => (i ? ctx.lineTo(X(t), Y(R)) : ctx.moveTo(X(t), Y(R))))
      ctx.stroke(); ctx.lineWidth = 1
    }
    ctx.fillStyle = '#38bdf8'; ctx.fillText('A (FE)', gx0 + 10, gy0 + 14)
    ctx.fillStyle = '#f472b6'; ctx.fillText('B (FE)', gx0 + 10, gy0 + 28)
    ctx.fillStyle = '#64748b'; ctx.fillText('dashed = closed form', gx0 + 10, gy0 + 42)

    // bottom status line
    ctx.fillStyle = '#e2e8f0'; ctx.font = '12px monospace'
    ctx.fillText(`mean ΔT = ${s.dT.toFixed(1)} K   elements = ${p.nEl}   B contact: ${r.B.contact ? 'yes' : 'no'}`, 60, 340)
    ctx.fillText(`A: R = ${(r.A.R / 1e3).toFixed(2)} kN  σ = ${(-r.A.R / segA[0].A / 1e6).toFixed(2)} MPa  max|u| = ${(Math.max(...r.A.u.map(Math.abs)) * 1e3).toFixed(3)} mm`, 60, 362)
    ctx.fillText(`B: R = ${(r.B.R / 1e3).toFixed(2)} kN (exact ${(r.exB / 1e3).toFixed(2)})  σ_st = ${(r.B.sig[0] / 1e6).toFixed(2)}  σ_al = ${(r.B.sig[r.B.sig.length - 1] / 1e6).toFixed(2)} MPa`, 60, 384)
    if (s.frame % 12 === 0)
      setRead({ dT: s.dT, rA: r.A.R, sA: -r.A.R / segA[0].A, uA: Math.max(...r.A.u.map(Math.abs)), rB: r.B.R, sSt: r.B.sig[0], sAl: r.B.sig[r.B.sig.length - 1], contact: r.B.contact, errB: Math.abs(r.B.R - r.exB) })
  }

  useEffect(() => {
    if (sim.current.histA.length === 0) reset()
    let raf = 0
    const loop = () => {
      if (playing) stepOnce()
      sim.current.frame++
      draw()
      raf = requestAnimationFrame(loop)
    }
    raf = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(raf)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playing])

  return (
    <div className="my-6 rounded-lg border border-slate-700 bg-slate-900 p-3 text-sm text-slate-200">
      <canvas ref={canvasRef} width={W} height={H} className="w-full rounded" />
      <div className="mt-3 grid gap-2 sm:grid-cols-2">
        <label className="flex items-center gap-2">bar A ΔT shape
          <select value={shape} onChange={(e) => setShape(e.target.value as Shape)} className="rounded bg-slate-800 px-2 py-1">
            {(Object.keys(SHAPES) as Shape[]).map((k) => <option key={k} value={k}>{k}</option>)}
          </select></label>
        <label className="flex items-center gap-2">bar B gap
          <input type="range" min={0} max={1} step={0.05} value={gapMm} onChange={(e) => { setGapMm(+e.target.value); reset() }} className="flex-1" />
          <span className="w-16 font-mono">{gapMm.toFixed(2)} mm</span></label>
        <label className="flex items-center gap-2">elements n
          <input type="range" min={4} max={100} step={1} value={nEl} onChange={(e) => setNEl(+e.target.value)} className="flex-1" />
          <span className="w-10 font-mono">{nEl}</span></label>
        <label className="flex items-center gap-2">sweep to ΔT
          <input type="range" min={20} max={150} step={5} value={dTmax} onChange={(e) => { setDTmax(+e.target.value); reset() }} className="flex-1" />
          <span className="w-14 font-mono">{dTmax} K</span></label>
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        <button onClick={() => setPlaying((v) => !v)} className="rounded bg-sky-600 px-3 py-1">{playing ? 'Pause' : 'Play'}</button>
        <button onClick={() => { setPlaying(false); for (let i = 0; i < 10; i++) stepOnce(); draw() }} className="rounded bg-slate-700 px-3 py-1">Step (+5 K)</button>
        <button onClick={() => { reset(); draw() }} className="rounded bg-slate-700 px-3 py-1">Reset</button>
      </div>
      <div className="mt-3 grid grid-cols-2 gap-x-4 font-mono text-xs sm:grid-cols-3">
        <span>ΔT = {read.dT.toFixed(1)} K</span>
        <span>A: σ = {(read.sA / 1e6).toFixed(2)} MPa</span>
        <span>A: max|u| = {(read.uA * 1e3).toFixed(3)} mm</span>
        <span>B: R = {(read.rB / 1e3).toFixed(2)} kN</span>
        <span>B: σ_st / σ_al = {(read.sSt / 1e6).toFixed(1)} / {(read.sAl / 1e6).toFixed(1)}</span>
        <span>B: |R−exact| = {read.errB.toExponential(1)} N, contact {read.contact ? 'yes' : 'no'}</span>
      </div>
    </div>
  )
}
