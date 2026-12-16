'use client'
import { useEffect, useRef, useState } from 'react'

const W = 720
const H = 380
const L = 2.0 // bar length [m]
const MATS = {
  steel: { label: 'steel', E: 200e9, a: 12e-6, sy: 250e6 },
  al: { label: 'aluminium', E: 70e9, a: 23e-6, sy: 150e6 },
} as const
type Mat = keyof typeof MATS

function state(dT: number, gapMm: number, lam: number, mat: Mat) {
  const m = MATS[mat]
  const free = m.a * dT * L // free expansion [m]
  const gap = gapMm * 1e-3
  const dTclose = gap / (m.a * L)
  const sigCr = (4 * Math.PI ** 2 * m.E) / (lam * lam) // fixed–fixed Euler
  const dTbuckle = dTclose + sigCr / (m.E * m.a)
  const dTyield = dTclose + m.sy / (m.E * m.a)
  let sig = Math.max(free - gap, 0) / L * m.E // compressive stress magnitude
  let mode: 'free' | 'contact' | 'buckled' | 'yield' = sig > 0 ? 'contact' : 'free'
  if (sig >= sigCr && sigCr <= m.sy) { sig = sigCr; mode = 'buckled' }
  else if (sig >= m.sy) { sig = m.sy; mode = 'yield' }
  return { free, gap, dTclose, sigCr, dTbuckle, dTyield, sig, mode, m }
}

function tempColor(t: number) {
  const u = Math.min(Math.max(t, 0), 1)
  const r = Math.round(60 + 195 * u)
  const g = Math.round(130 - 60 * u)
  const b = Math.round(220 - 190 * u)
  return `rgb(${r},${g},${b})`
}

export function ThermalBarConstraintLab() {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [target, setTarget] = useState(80)
  const [gapMm, setGapMm] = useState(0.4)
  const [lam, setLam] = useState(300)
  const [mat, setMat] = useState<Mat>('steel')
  const [playing, setPlaying] = useState(true)
  const [view, setView] = useState({ dT: 0, sig: 0, mode: 'free' })
  const sim = useRef({ dT: 0, dir: 1, frame: 0 })
  const params = useRef({ target, gapMm, lam, mat })
  params.current = { target, gapMm, lam, mat }

  const advance = () => {
    const s = sim.current
    const p = params.current
    s.dT += s.dir * Math.max(p.target / 180, 0.05)
    if (s.dT >= p.target) { s.dT = p.target; s.dir = -1 }
    if (s.dT <= 0) { s.dT = 0; s.dir = 1 }
  }

  const draw = () => {
    const c = canvasRef.current
    if (!c) return
    const ctx = c.getContext('2d')
    if (!ctx) return
    const p = params.current
    const dT = sim.current.dT
    const st = state(dT, p.gapMm, p.lam, p.mat)
    ctx.fillStyle = '#0f172a'
    ctx.fillRect(0, 0, W, H)

    // --- bar between two walls (top half) ---
    const x0 = 70
    const barPx = 520
    const scale = 120 // exaggeration of axial displacement: 1 mm -> 120 px
    const yC = 95
    const wallR = x0 + barPx + st.gap * 1e3 * scale
    ctx.fillStyle = '#475569'
    ctx.fillRect(x0 - 18, yC - 55, 18, 110)
    ctx.fillRect(wallR, yC - 55, 18, 110)
    ctx.strokeStyle = '#64748b'
    for (let k = -50; k < 55; k += 12) {
      ctx.beginPath(); ctx.moveTo(x0 - 18, yC + k); ctx.lineTo(x0 - 28, yC + k + 8); ctx.stroke()
      ctx.beginPath(); ctx.moveTo(wallR + 18, yC + k); ctx.lineTo(wallR + 28, yC + k + 8); ctx.stroke()
    }
    // ghost of free expansion
    const freeEnd = x0 + barPx + st.free * 1e3 * scale
    ctx.setLineDash([5, 4])
    ctx.strokeStyle = '#94a3b8'
    ctx.strokeRect(x0, yC - 12, freeEnd - x0, 24)
    ctx.setLineDash([])
    ctx.fillStyle = '#94a3b8'
    ctx.font = '11px monospace'
    ctx.fillText('free expansion (ghost)', Math.min(freeEnd - 150, 560), yC - 18)
    // actual bar
    const end = Math.min(freeEnd, wallR)
    const amp = st.mode === 'buckled' ? Math.min(40, 8 + (dT - st.dTbuckle) * 1.5) : 0
    const col = tempColor(dT / 150)
    ctx.fillStyle = col
    ctx.beginPath()
    const nS = 60
    for (let i = 0; i <= nS; i++) {
      const s = i / nS
      const y = yC - amp * 0.5 * (1 - Math.cos(2 * Math.PI * s)) - 9
      const x = x0 + s * (end - x0)
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y)
    }
    for (let i = nS; i >= 0; i--) {
      const s = i / nS
      const y = yC - amp * 0.5 * (1 - Math.cos(2 * Math.PI * s)) + 9
      ctx.lineTo(x0 + s * (end - x0), y)
    }
    ctx.closePath(); ctx.fill()
    // stress arrows on walls
    if (st.sig > 0) {
      const len = 10 + 50 * Math.min(st.sig / st.m.sy, 1)
      ctx.strokeStyle = '#f87171'; ctx.fillStyle = '#f87171'; ctx.lineWidth = 3
      for (const [xa, d] of [[x0 - 20, -1], [wallR + 20, 1]] as const) {
        ctx.beginPath(); ctx.moveTo(xa, yC); ctx.lineTo(xa + d * len, yC); ctx.stroke()
        ctx.beginPath(); ctx.moveTo(xa + d * (len + 8), yC); ctx.lineTo(xa + d * len, yC - 6); ctx.lineTo(xa + d * len, yC + 6); ctx.fill()
      }
      ctx.lineWidth = 1
    }
    ctx.fillStyle = '#e2e8f0'
    ctx.font = '12px monospace'
    ctx.fillText(`L = 2 m ${st.m.label}, axial displacement ×${scale} px/mm (gap ${p.gapMm.toFixed(2)} mm)`, x0, 178)

    // --- sigma vs dT plot (bottom half) ---
    const px0 = 70, px1 = 690, py0 = 350, py1 = 205
    const dTmax = 160
    const sMax = st.m.sy * 1.1
    const X = (t: number) => px0 + (t / dTmax) * (px1 - px0)
    const Y = (s: number) => py0 - (s / sMax) * (py0 - py1)
    ctx.strokeStyle = '#475569'
    ctx.beginPath(); ctx.moveTo(px0, py1); ctx.lineTo(px0, py0); ctx.lineTo(px1, py0); ctx.stroke()
    ctx.fillStyle = '#94a3b8'; ctx.font = '11px monospace'
    for (let t = 0; t <= dTmax; t += 40) ctx.fillText(`${t}`, X(t) - 8, py0 + 14)
    ctx.fillText('ΔT [K]', px1 - 40, py0 - 6)
    ctx.fillText('|σ| [MPa]', px0 + 4, py1 + 4)
    for (let s = 0; s <= st.m.sy; s += 50e6) ctx.fillText(`${s / 1e6}`, px0 - 32, Y(s) + 4)
    // yield and Euler lines
    ctx.setLineDash([4, 4])
    ctx.strokeStyle = '#fbbf24'
    ctx.beginPath(); ctx.moveTo(px0, Y(st.m.sy)); ctx.lineTo(px1, Y(st.m.sy)); ctx.stroke()
    ctx.strokeStyle = '#a78bfa'
    if (st.sigCr < sMax) { ctx.beginPath(); ctx.moveTo(px0, Y(st.sigCr)); ctx.lineTo(px1, Y(st.sigCr)); ctx.stroke() }
    ctx.setLineDash([])
    ctx.fillStyle = '#fbbf24'; ctx.fillText('yield', px1 - 40, Y(st.m.sy) - 4)
    ctx.fillStyle = '#a78bfa'; if (st.sigCr < sMax) ctx.fillText('Euler σ_cr', px1 - 80, Y(st.sigCr) - 4)
    // response curve
    ctx.strokeStyle = '#38bdf8'; ctx.lineWidth = 2
    ctx.beginPath()
    for (let i = 0; i <= 320; i++) {
      const t = (i / 320) * dTmax
      const s = state(t, p.gapMm, p.lam, p.mat).sig
      if (i === 0) ctx.moveTo(X(t), Y(s)); else ctx.lineTo(X(t), Y(s))
    }
    ctx.stroke(); ctx.lineWidth = 1
    ctx.fillStyle = '#f87171'
    ctx.beginPath(); ctx.arc(X(Math.min(dT, dTmax)), Y(st.sig), 6, 0, 2 * Math.PI); ctx.fill()
    const modeCol = { free: '#4ade80', contact: '#38bdf8', buckled: '#a78bfa', yield: '#fbbf24' }[st.mode]
    ctx.fillStyle = modeCol; ctx.font = 'bold 13px monospace'
    ctx.fillText(`state: ${st.mode}`, 520, 30)
  }

  useEffect(() => {
    let raf = 0
    const loop = () => {
      if (playing) advance()
      draw()
      const s = sim.current
      if (++s.frame % 12 === 0) {
        const st = state(s.dT, params.current.gapMm, params.current.lam, params.current.mat)
        setView({ dT: s.dT, sig: st.sig, mode: st.mode })
      }
      raf = requestAnimationFrame(loop)
    }
    raf = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(raf)
  }, [playing])

  const st = state(view.dT, gapMm, lam, mat)
  const fmt = (v: number) => (Number.isFinite(v) ? v.toFixed(1) : '—')
  return (
    <div className="my-6 rounded-lg border border-slate-700 bg-slate-900 p-3 text-sm text-slate-200">
      <canvas ref={canvasRef} width={W} height={H} className="w-full rounded" />
      <div className="mt-3 grid gap-2 sm:grid-cols-2">
        <label className="flex items-center gap-2">ΔT max
          <input type="range" min={10} max={160} step={1} value={target} onChange={(e) => setTarget(+e.target.value)} className="flex-1" />
          <span className="w-14 font-mono">{target} K</span></label>
        <label className="flex items-center gap-2">gap δ
          <input type="range" min={0} max={1.5} step={0.05} value={gapMm} onChange={(e) => setGapMm(+e.target.value)} className="flex-1" />
          <span className="w-16 font-mono">{gapMm.toFixed(2)} mm</span></label>
        <label className="flex items-center gap-2">slenderness L/r
          <input type="range" min={60} max={1200} step={10} value={lam} onChange={(e) => setLam(+e.target.value)} className="flex-1" />
          <span className="w-14 font-mono">{lam}</span></label>
        <label className="flex items-center gap-2">material
          <select value={mat} onChange={(e) => setMat(e.target.value as Mat)} className="rounded bg-slate-800 px-2 py-1">
            <option value="steel">steel (E 200 GPa, α 12e-6)</option>
            <option value="al">aluminium (E 70 GPa, α 23e-6)</option>
          </select></label>
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        <button onClick={() => setPlaying((v) => !v)} className="rounded bg-sky-600 px-3 py-1">{playing ? 'Pause' : 'Play'}</button>
        <button onClick={() => { setPlaying(false); for (let i = 0; i < 10; i++) advance(); draw() }} className="rounded bg-slate-700 px-3 py-1">Step (+10 frames)</button>
        <button onClick={() => { sim.current.dT = 0; sim.current.dir = 1; draw() }} className="rounded bg-slate-700 px-3 py-1">Reset</button>
      </div>
      <div className="mt-3 grid grid-cols-2 gap-x-4 font-mono text-xs sm:grid-cols-3">
        <span>ΔT = {view.dT.toFixed(1)} K</span>
        <span>|σ| = {(view.sig / 1e6).toFixed(1)} MPa</span>
        <span>state = {view.mode}</span>
        <span>ΔT_close = {fmt(st.dTclose)} K</span>
        <span>ΔT_buckle = {fmt(st.dTbuckle)} K</span>
        <span>ΔT_yield = {fmt(st.dTyield)} K</span>
      </div>
    </div>
  )
}
