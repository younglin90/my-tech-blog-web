'use client'

import { useCallback, useEffect, useRef, useState } from 'react'

const W = 680
const H = 400
const L1 = { x0: 60, y0: 30, w: 320, h: 300 }
const L2 = { x0: 430, y0: 30, w: 220, h: 300 }
const PRESETS = {
  aluminum: { k: 200, D: 5, h: 100 },
  plastic: { k: 0.2, D: 8, h: 100 },
  'plastic-h400': { k: 0.2, D: 8, h: 400 },
} as const
type PName = keyof typeof PRESETS
const TB = 50 // base excess temperature [K]

// same cell-centred FVM as the Python fin_fvm, solved with the Thomas algorithm
function finFvm(k: number, D: number, h: number, L: number, N: number) {
  const A = (Math.PI * D * D) / 4, P = Math.PI * D, dx = L / N
  const G = (k * A) / dx, Gb = (k * A) / (dx / 2), Gt = 1 / (dx / (2 * k * A) + 1 / (h * A))
  const lo = new Float64Array(N), di = new Float64Array(N), up = new Float64Array(N), r = new Float64Array(N)
  for (let i = 0; i < N; i++) {
    let d = h * P * dx
    if (i > 0) { lo[i] = -G; d += G } else { d += Gb; r[i] = Gb * TB }
    if (i < N - 1) { up[i] = -G; d += G } else d += Gt
    di[i] = d
  }
  for (let i = 1; i < N; i++) { const w = lo[i] / di[i - 1]; di[i] -= w * up[i - 1]; r[i] -= w * r[i - 1] }
  const th = new Float64Array(N)
  th[N - 1] = r[N - 1] / di[N - 1]
  for (let i = N - 2; i >= 0; i--) th[i] = (r[i] - up[i] * th[i + 1]) / di[i]
  return { q: Gb * (TB - th[0]), th }
}
function finExact(k: number, D: number, h: number, L: number, adiabatic = false) {
  const A = (Math.PI * D * D) / 4, P = Math.PI * D
  const m = Math.sqrt((h * P) / (k * A)), M = Math.sqrt(h * P * k * A) * TB, a = h / (m * k)
  if (adiabatic) return M * Math.tanh(m * L)
  return (M * (Math.sinh(m * L) + a * Math.cosh(m * L))) / (Math.cosh(m * L) + a * Math.sinh(m * L))
}

export function FinLengthFvmRace() {
  const cvRef = useRef<HTMLCanvasElement>(null)
  const [preset, setPreset] = useState<PName>('aluminum')
  const [hScale, setHScale] = useState(1)
  const [N, setN] = useState(10)
  const [target, setTarget] = useState(3)
  const [playing, setPlaying] = useState(false)
  const [, setTick] = useState(0)
  const run = useRef({ mL: 0.1, pts: [] as { mL: number; fvm: number; ex: number; lc: number }[], frame: 0 })
  const p = PRESETS[preset]
  const k = p.k, D = p.D / 1000, h = p.h * hScale
  const m = Math.sqrt((4 * h) / (k * D)), a = h / (m * k)
  const cfg = useRef({ k, D, h, m, a, N, target })
  cfg.current = { k, D, h, m, a, N, target }

  const advance = useCallback(() => {
    const { k, D, h, m, N, target } = cfg.current
    const r = run.current
    if (r.mL > target + 1e-9) return false
    const L = r.mL / m
    r.pts.push({ mL: r.mL, fvm: finFvm(k, D, h, L, N).q, ex: finExact(k, D, h, L), lc: finExact(k, D, h, L + D / 4, true) })
    r.mL = Math.round((r.mL + 0.05) * 100) / 100
    return true
  }, [])

  const draw = useCallback(() => {
    const cv = cvRef.current; if (!cv) return
    const ctx = cv.getContext('2d'); if (!ctx) return
    const { k, D, h, m, a, N } = cfg.current
    const r = run.current
    ctx.fillStyle = '#0b1220'; ctx.fillRect(0, 0, W, H); ctx.font = '12px sans-serif'
    const qbare = h * (Math.PI * D * D) / 4 * TB
    const qmax = Math.max(qbare, finExact(k, D, h, 0.1 / m), finExact(k, D, h, 5 / m)) * 1.15
    const { x0, y0, w, h: ph } = L1
    ctx.strokeStyle = '#475569'; ctx.strokeRect(x0, y0, w, ph)
    const X = (v: number) => x0 + (v / 5) * w, Y = (q: number) => y0 + ph - (q / qmax) * ph
    ctx.strokeStyle = '#334155'
    for (let v = 1; v <= 4; v++) { ctx.beginPath(); ctx.moveTo(X(v), y0); ctx.lineTo(X(v), y0 + ph); ctx.stroke() }
    ctx.setLineDash([5, 4]); ctx.strokeStyle = '#f87171'; ctx.beginPath(); ctx.moveTo(x0, Y(qbare)); ctx.lineTo(x0 + w, Y(qbare)); ctx.stroke(); ctx.setLineDash([])
    const line = (key: 'ex' | 'lc', col: string) => {
      ctx.strokeStyle = col; ctx.beginPath()
      r.pts.forEach((pt, i) => (i ? ctx.lineTo(X(pt.mL), Y(pt[key])) : ctx.moveTo(X(pt.mL), Y(pt[key])))); ctx.stroke()
    }
    ctx.lineWidth = 2; line('ex', '#34d399'); ctx.lineWidth = 1; line('lc', '#a78bfa')
    ctx.fillStyle = '#fbbf24'; r.pts.forEach((pt, i) => { if (i % 4 === 0) ctx.fillRect(X(pt.mL) - 2, Y(pt.fvm) - 2, 4, 4) })
    ctx.fillStyle = '#cbd5e1'
    for (let v = 0; v <= 5; v++) ctx.fillText(String(v), X(v) - 3, y0 + ph + 14)
    ctx.fillText('mL', x0 + w - 16, y0 + ph + 28); ctx.fillText(`q [W] (max ${qmax.toFixed(3)})`, x0, y0 - 8)
    ctx.fillStyle = '#34d399'; ctx.fillText('exact, convective tip', x0 + 8, y0 + 16)
    ctx.fillStyle = '#fbbf24'; ctx.fillText(`FVM, N = ${N}`, x0 + 8, y0 + 32)
    ctx.fillStyle = '#a78bfa'; ctx.fillText('adiabatic tip, Lc = L + D/4', x0 + 8, y0 + 48)
    ctx.fillStyle = '#f87171'; ctx.fillText('no fin', x0 + w - 42, Y(qbare) - 4)
    // right panel: cell temperatures at current length vs exact profile
    const last = r.pts[r.pts.length - 1]
    const g = L2
    ctx.strokeStyle = '#475569'; ctx.strokeRect(g.x0, g.y0, g.w, g.h)
    ctx.fillStyle = '#cbd5e1'; ctx.fillText('θ/θ_b along fin (x/L)', g.x0, g.y0 - 8)
    if (last) {
      const L = last.mL / m, mm = last.mL
      ctx.strokeStyle = '#34d399'; ctx.beginPath()
      for (let j = 0; j <= 60; j++) {
        const s = mm * (1 - j / 60)
        const th = (Math.cosh(s) + a * Math.sinh(s)) / (Math.cosh(mm) + a * Math.sinh(mm))
        const px = g.x0 + (j / 60) * g.w, py = g.y0 + g.h - th * g.h
        j ? ctx.lineTo(px, py) : ctx.moveTo(px, py)
      }
      ctx.stroke()
      const { th } = finFvm(k, D, h, L, N)
      ctx.fillStyle = '#fbbf24'
      for (let i = 0; i < N; i++) ctx.fillRect(g.x0 + ((i + 0.5) / N) * g.w - 2.5, g.y0 + g.h - (th[i] / TB) * g.h - 2.5, 5, 5)
    }
  }, [])

  const reset = useCallback(() => { run.current = { mL: 0.1, pts: [], frame: 0 }; advance(); draw(); setTick((v) => v + 1) }, [advance, draw])
  useEffect(() => { reset() }, [preset, hScale, N, target, reset])

  useEffect(() => {
    if (!playing) return
    let raf = 0
    const loop = () => {
      const more = advance(); draw()
      if (++run.current.frame % 10 === 0 || !more) setTick((v) => v + 1)
      if (!more) { setPlaying(false); return }
      raf = requestAnimationFrame(loop)
    }
    raf = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(raf)
  }, [playing, advance, draw])

  const last = run.current.pts[run.current.pts.length - 1]
  const L = last ? last.mL / m : 0
  const e1 = last ? Math.abs(last.fvm - last.ex) / last.ex : 0
  const e2 = last ? Math.abs(finFvm(k, D, h, L, 2 * N).q - last.ex) / last.ex : 0
  const qbare = h * (Math.PI * D * D) / 4 * TB
  return (
    <div style={{ border: '1px solid #334155', borderRadius: 12, padding: 12, margin: '1.5rem 0', background: '#0b1220', color: '#e2e8f0' }}>
      <canvas ref={cvRef} width={W} height={H} style={{ width: '100%', height: 'auto', display: 'block', borderRadius: 8 }} />
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 8 }}>
        {(Object.keys(PRESETS) as PName[]).map((n) => (
          <button key={n} onClick={() => { setPreset(n); setHScale(1) }} style={{ fontWeight: n === preset ? 700 : 400 }}>{n}</button>
        ))}
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(160px,1fr))', gap: 10, marginTop: 8, fontSize: 14 }}>
        <label>h = {h.toFixed(0)} W/m²K<input type="range" min={0.1} max={4} step={0.05} value={hScale} onChange={(e) => setHScale(Number(e.target.value))} style={{ width: '100%' }} /></label>
        <label>cells N = {N}<input type="range" min={4} max={80} step={2} value={N} onChange={(e) => setN(Number(e.target.value))} style={{ width: '100%' }} /></label>
        <label>sweep up to mL = {target.toFixed(1)}<input type="range" min={0.5} max={5} step={0.5} value={target} onChange={(e) => setTarget(Number(e.target.value))} style={{ width: '100%' }} /></label>
      </div>
      <div style={{ display: 'flex', gap: 8, marginTop: 8, flexWrap: 'wrap', alignItems: 'center' }}>
        <button onClick={() => setPlaying((v) => !v)}>{playing ? 'Pause' : 'Play'}</button>
        <button onClick={() => { advance(); draw(); setTick((v) => v + 1) }}>Step</button>
        <button onClick={() => { setPlaying(false); reset() }}>Reset</button>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(150px,1fr))', gap: 6, marginTop: 8, fontSize: 13, fontFamily: 'monospace' }}>
        <span>k={k} D={p.D}mm</span>
        <span>a = {a.toFixed(3)}</span>
        <span style={{ color: 2 * a * a < 0.1 ? '#34d399' : '#f87171' }}>Bi_r = {(2 * a * a).toFixed(4)}</span>
        <span>mL = {last ? last.mL.toFixed(2) : '-'}</span>
        <span>q_FVM = {last ? last.fvm.toFixed(4) : '-'} W</span>
        <span>q_exact = {last ? last.ex.toFixed(4) : '-'} W</span>
        <span>ε = {last ? (last.ex / qbare).toFixed(3) : '-'}</span>
        <span>rel.err(N) = {e1.toExponential(3)}</span>
        <span>order N→2N = {e2 > 0 ? Math.log2(e1 / e2).toFixed(2) : '-'}</span>
        <span>Lc err = {last ? (Math.abs(last.lc - last.ex) / last.ex).toExponential(2) : '-'}</span>
      </div>
    </div>
  )
}
