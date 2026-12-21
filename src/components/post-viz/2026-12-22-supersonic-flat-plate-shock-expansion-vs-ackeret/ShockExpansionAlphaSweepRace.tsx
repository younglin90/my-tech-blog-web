'use client'
import { useEffect, useRef, useState } from 'react'

const W = 720
const H = 460
const D = Math.PI / 180

// same functions as pm_nu, pm_mach, tbm_theta, weak_beta, shock_p, expand_p in the Python code
function makeGas(G: number) {
  const pmNu = (M: number) => {
    const a = Math.sqrt((G + 1) / (G - 1)), b = Math.sqrt(M * M - 1)
    return a * Math.atan(b / a) - Math.atan(b)
  }
  const pmMach = (nu: number) => {
    let lo = 1, hi = 50
    for (let i = 0; i < 60; i++) { const m = 0.5 * (lo + hi); if (pmNu(m) < nu) lo = m; else hi = m }
    return 0.5 * (lo + hi)
  }
  const tbm = (b: number, M: number) => {
    const s = M * M * Math.sin(b) ** 2
    return Math.atan((2 / Math.tan(b)) * (s - 1) / (M * M * (G + Math.cos(2 * b)) + 2))
  }
  const thetaMax = (M: number) => {
    const mu = Math.asin(1 / M); let bk = mu, tk = 0
    for (let i = 0; i <= 800; i++) { const b = mu + (i * (Math.PI / 2 - mu)) / 800; const t = tbm(b, M); if (t > tk) { tk = t; bk = b } }
    return { tk, bk, mu }
  }
  const shockP = (th: number, M: number) => {
    const { tk, bk, mu } = thetaMax(M)
    if (th > tk) return null
    let lo = mu, hi = bk
    for (let i = 0; i < 60; i++) { const m = 0.5 * (lo + hi); if (tbm(m, M) < th) lo = m; else hi = m }
    const Mn = M * Math.sin(0.5 * (lo + hi))
    return 1 + (2 * G) / (G + 1) * (Mn * Mn - 1)
  }
  const expandP = (th: number, M: number) => {
    const M2 = pmMach(pmNu(M) + th)
    return ((1 + 0.5 * (G - 1) * M * M) / (1 + 0.5 * (G - 1) * M2 * M2)) ** (G / (G - 1))
  }
  const clSE = (a: number, M: number) => {
    const pl = shockP(a, M); if (pl === null) return null
    return ((pl - expandP(a, M)) / (0.5 * G * M * M)) * Math.cos(a)
  }
  const clAck = (a: number, M: number) => (4 * a) / Math.sqrt(M * M - 1)
  const clBus = (a: number, M: number) => clAck(a, M) * Math.cos(a) // theta^2 terms cancel on a flat plate
  return { clSE, clAck, clBus, thetaMax }
}

type Pt = { x: number; se: number; ak: number; bu: number }
type Mode = 'alpha' | 'mach'

export function ShockExpansionAlphaSweepRace() {
  const [mode, setMode] = useState<Mode>('alpha')
  const [M, setM] = useState(2.5)
  const [aFix, setAFix] = useState(5)
  const [g, setG] = useState(1.4)
  const [run, setRun] = useState(true)
  const [ro, setRo] = useState({ x: 0, se: 0, ak: 0, bu: 0, done: false, lim: 0 })
  const ref = useRef<HTMLCanvasElement>(null)
  const st = useRef({ x: 0, pts: [] as Pt[], done: false, frame: 0 })
  const runRef = useRef(run)
  const stepReq = useRef(0)
  runRef.current = run

  const reset = () => { st.current = { x: 0, pts: [], done: false, frame: 0 } }
  useEffect(reset, [mode, M, aFix, g])

  useEffect(() => {
    const cv = ref.current; if (!cv) return
    const ctx = cv.getContext('2d'); if (!ctx) return
    const gas = makeGas(g)
    const lim = mode === 'alpha' ? gas.thetaMax(M).tk / D : 8
    const x0 = mode === 'alpha' ? 0 : 1.05
    const dx = mode === 'alpha' ? 0.25 : 0.025
    const advance = () => {
      const s = st.current; if (s.done) return
      const x = s.x === 0 && mode === 'mach' ? x0 : s.x + dx
      const a = mode === 'alpha' ? x * D : aFix * D
      const Mm = mode === 'alpha' ? M : x
      const se = gas.clSE(a, Mm)
      if (x > lim || (se === null && mode === 'alpha')) { s.done = true; return }
      s.x = x
      if (se === null) return
      if (x > 0) s.pts.push({ x, se, ak: gas.clAck(a, Mm), bu: gas.clBus(a, Mm) })
    }
    const pl = { l: 60, r: 700, t1: 20, b1: 230, t2: 270, b2: 420 }
    let id = 0
    const tick = () => {
      const s = st.current
      if (runRef.current && s.frame % 2 === 0) advance()
      while (stepReq.current > 0) { advance(); stepReq.current-- }
      s.frame++
      ctx.fillStyle = '#0f172a'; ctx.fillRect(0, 0, W, H)
      const xmax = mode === 'alpha' ? Math.max(5, Math.ceil(lim / 5) * 5) : 8
      const xmin = mode === 'alpha' ? 0 : 1
      const X = (v: number) => pl.l + ((v - xmin) / (xmax - xmin)) * (pl.r - pl.l)
      const ymax1 = Math.max(0.2, ...s.pts.map((p) => Math.max(p.se, p.ak))) * 1.1
      const Y1 = (v: number) => pl.b1 - (v / ymax1) * (pl.b1 - pl.t1)
      const Y2 = (v: number) => pl.t2 + ((pl.b2 - pl.t2) * (10 - v)) / 40 // range +10 .. -30 %
      ctx.strokeStyle = '#334155'; ctx.lineWidth = 1; ctx.font = '11px monospace'; ctx.fillStyle = '#94a3b8'
      for (let k = 0; k <= 4; k++) { const v = (ymax1 * k) / 4; ctx.beginPath(); ctx.moveTo(pl.l, Y1(v)); ctx.lineTo(pl.r, Y1(v)); ctx.stroke(); ctx.fillText(v.toFixed(2), 14, Y1(v) + 4) }
      for (let v = 10; v >= -30; v -= 10) { ctx.beginPath(); ctx.moveTo(pl.l, Y2(v)); ctx.lineTo(pl.r, Y2(v)); ctx.stroke(); ctx.fillText(`${v}%`, 14, Y2(v) + 4) }
      const nx = mode === 'alpha' ? xmax / 5 : 7
      for (let k = 0; k <= nx; k++) { const v = xmin + ((xmax - xmin) * k) / nx; ctx.fillText(mode === 'alpha' ? `${v.toFixed(0)}` : v.toFixed(0), X(v) - 6, pl.b2 + 16) }
      ctx.fillText(mode === 'alpha' ? 'alpha [deg]' : 'M_inf', pl.r - 70, pl.b2 + 32)
      ctx.fillText('cl', 30, pl.t1 + 10); ctx.fillText('(lin - SE)/SE', pl.l + 4, pl.t2 + 12)
      if (mode === 'alpha') { ctx.strokeStyle = '#ef4444'; ctx.setLineDash([4, 4]); ctx.beginPath(); ctx.moveTo(X(lim), pl.t1); ctx.lineTo(X(lim), pl.b2); ctx.stroke(); ctx.setLineDash([]); ctx.fillStyle = '#ef4444'; ctx.fillText('theta_max', X(lim) - 30, pl.t1 + 10) }
      const line = (f: (p: Pt) => number, Y: (v: number) => number, c: string, w = 2) => {
        ctx.strokeStyle = c; ctx.lineWidth = w; ctx.beginPath()
        s.pts.forEach((p, i) => { const y = Math.max(pl.t1, Y(f(p))); i ? ctx.lineTo(X(p.x), y) : ctx.moveTo(X(p.x), y) }); ctx.stroke()
      }
      line((p) => p.se, Y1, '#facc15', 2.5); line((p) => p.ak, Y1, '#38bdf8'); line((p) => p.bu, Y1, '#a78bfa')
      ctx.save(); ctx.beginPath(); ctx.rect(pl.l, pl.t2, pl.r - pl.l, pl.b2 - pl.t2); ctx.clip()
      ctx.strokeStyle = '#e2e8f0'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(pl.l, Y2(0)); ctx.lineTo(pl.r, Y2(0)); ctx.stroke()
      line((p) => (100 * (p.ak - p.se)) / p.se, Y2, '#38bdf8'); line((p) => (100 * (p.bu - p.se)) / p.se, Y2, '#a78bfa')
      ctx.restore()
      const last = s.pts[s.pts.length - 1]
      if (last) { ctx.fillStyle = '#facc15'; ctx.beginPath(); ctx.arc(X(last.x), Y1(last.se), 4, 0, 7); ctx.fill() }
      ctx.font = '12px sans-serif'
      ctx.fillStyle = '#facc15'; ctx.fillText('shock-expansion (exact inviscid)', pl.l + 10, pl.t1 + 14)
      ctx.fillStyle = '#38bdf8'; ctx.fillText('Ackeret 4a/beta', pl.l + 10, pl.t1 + 30)
      ctx.fillStyle = '#a78bfa'; ctx.fillText('Busemann 2nd order', pl.l + 10, pl.t1 + 46)
      if (s.frame % 12 === 0) setRo(last ? { ...last, done: s.done, lim } : { x: 0, se: 0, ak: 0, bu: 0, done: s.done, lim })
      id = requestAnimationFrame(tick)
    }
    id = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(id)
  }, [mode, M, aFix, g])

  const e = (v: number) => (ro.se ? ((100 * (v - ro.se)) / ro.se).toFixed(2) : '—')
  return (
    <div className="my-6 rounded-lg border border-slate-700 bg-slate-900 p-3 text-sm text-slate-200">
      <canvas ref={ref} width={W} height={H} className="w-full rounded" />
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <button onClick={() => setRun(!run)} className="rounded bg-slate-700 px-3 py-1">{run ? 'Pause' : 'Play'}</button>
        <button onClick={() => { setRun(false); stepReq.current += 1 }} className="rounded bg-slate-700 px-3 py-1">Step</button>
        <button onClick={reset} className="rounded bg-slate-700 px-3 py-1">Reset</button>
        <select value={mode} onChange={(ev) => setMode(ev.target.value as Mode)} className="rounded bg-slate-800 px-2 py-1">
          <option value="alpha">sweep alpha (table B)</option>
          <option value="mach">sweep M_inf (table C)</option>
        </select>
      </div>
      <div className="mt-3 grid gap-2 sm:grid-cols-3">
        <label className="flex items-center gap-2">M_inf
          <input type="range" min={1.2} max={8} step={0.1} value={M} disabled={mode === 'mach'} onChange={(ev) => setM(+ev.target.value)} className="flex-1" />
          <span className="w-10 font-mono">{M.toFixed(1)}</span></label>
        <label className="flex items-center gap-2">alpha
          <input type="range" min={1} max={15} step={0.5} value={aFix} disabled={mode === 'alpha'} onChange={(ev) => setAFix(+ev.target.value)} className="flex-1" />
          <span className="w-10 font-mono">{aFix.toFixed(1)}</span></label>
        <label className="flex items-center gap-2">gamma
          <input type="range" min={1.1} max={1.67} step={0.01} value={g} onChange={(ev) => setG(+ev.target.value)} className="flex-1" />
          <span className="w-10 font-mono">{g.toFixed(2)}</span></label>
      </div>
      <div className="mt-2 flex flex-wrap gap-4 font-mono text-xs">
        <span>{mode === 'alpha' ? `alpha = ${ro.x.toFixed(2)} deg` : `M_inf = ${ro.x.toFixed(3)}`}</span>
        <span className="text-yellow-300">cl SE = {ro.se.toFixed(4)}</span>
        <span className="text-sky-400">Ackeret {ro.ak.toFixed(4)} ({e(ro.ak)} %)</span>
        <span className="text-violet-400">Busemann {ro.bu.toFixed(4)} ({e(ro.bu)} %)</span>
        {mode === 'alpha' && <span className="text-red-400">theta_max = {ro.lim.toFixed(2)} deg</span>}
        {ro.done && <span className="text-emerald-400">sweep finished</span>}
      </div>
    </div>
  )
}
