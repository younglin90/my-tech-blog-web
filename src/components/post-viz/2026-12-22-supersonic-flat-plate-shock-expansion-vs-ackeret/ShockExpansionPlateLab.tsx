'use client'
import { useEffect, useMemo, useRef, useState } from 'react'

const W = 720
const H = 420
const G = 1.4
const D = Math.PI / 180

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
function weakBeta(th: number, M: number): number | null {
  const mu = Math.asin(1 / M)
  let bk = mu, tk = 0
  for (let i = 0; i <= 400; i++) { const b = mu + (i * (Math.PI / 2 - mu)) / 400; const t = tbm(b, M); if (t > tk) { tk = t; bk = b } }
  if (th > tk) return null
  let lo = mu, hi = bk
  for (let i = 0; i < 60; i++) { const m = 0.5 * (lo + hi); if (tbm(m, M) < th) lo = m; else hi = m }
  return 0.5 * (lo + hi)
}
function shock(th: number, M: number) {
  const b = weakBeta(th, M)
  if (b === null) return null
  const Mn = M * Math.sin(b)
  const pr = 1 + (2 * G) / (G + 1) * (Mn * Mn - 1)
  const Mn2 = Math.sqrt((1 + 0.5 * (G - 1) * Mn * Mn) / (G * Mn * Mn - 0.5 * (G - 1)))
  return { pr, M2: Mn2 / Math.sin(b - th), b }
}
function expand(th: number, M: number) {
  const M2 = pmMach(pmNu(M) + th)
  const t = (1 + 0.5 * (G - 1) * M * M) / (1 + 0.5 * (G - 1) * M2 * M2)
  return { pr: t ** (G / (G - 1)), M2 }
}

type P = { x: number; y: number }

export function ShockExpansionPlateLab() {
  const [M, setM] = useState(2.5)
  const [aDeg, setADeg] = useState(10)
  const [run, setRun] = useState(true)
  const ref = useRef<HTMLCanvasElement>(null)
  const parts = useRef<P[]>([])

  const s = useMemo(() => {
    const a = aDeg * D
    const lo = shock(a, M)
    const up = expand(a, M)
    const q = 0.5 * G * M * M
    const bet = Math.sqrt(M * M - 1)
    const ackL = 1 + q * (2 * a / bet), ackU = 1 - q * (2 * a / bet)
    const clA = (4 * a) / bet
    const clSE = lo ? ((lo.pr - up.pr) / q) * Math.cos(a) : NaN
    const teU = shock(a, up.M2)
    const teL = lo ? expand(a, lo.M2) : null
    return { a, lo, up, ackL, ackU, clA, clSE, teU, teL }
  }, [M, aDeg])

  useEffect(() => {
    if (parts.current.length === 0) {
      for (let i = 0; i < 160; i++) parts.current.push({ x: Math.random() * 470, y: 30 + Math.random() * (H - 60) })
    }
  }, [])

  useEffect(() => {
    const cv = ref.current
    if (!cv) return
    const ctx = cv.getContext('2d')
    if (!ctx) return
    let id = 0
    const L = 260, xLE = 110, yLE = H / 2 - Math.sin(s.a) * L / 2
    const xTE = xLE + L * Math.cos(s.a), yTE = yLE + L * Math.sin(s.a)
    const mu1 = Math.asin(1 / M)
    const muU = Math.asin(1 / s.up.M2)
    const fan1 = -mu1, fan2 = -(muU - s.a) // screen angles (y down → negative = up)
    const betaL = s.lo ? s.lo.b : 0
    const teUang = s.teU ? -(s.teU.b - s.a) : 0 // upper TE shock relative to horizontal (screen)
    const teLang = s.teL ? Math.asin(1 / s.teL.M2) : 0
    const ray = (x0: number, y0: number, ang: number, len: number) => {
      ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x0 + len * Math.cos(ang), y0 + len * Math.sin(ang)); ctx.stroke()
    }
    // direction of local flow: 0 = horizontal, s.a = along plate (screen down-right)
    const dirAt = (x: number, y: number) => {
      const side = (xTE - xLE) * (y - yLE) - (yTE - yLE) * (x - xLE) // <0 above plate
      if (x < xLE) return { d: 0, r: 0 }
      if (side < 0) {
        const phi = Math.atan2(y - yLE, x - xLE)
        let d = 0
        if (phi > fan2) d = s.a; else if (phi > fan1) d = s.a * (fan1 - phi) / (fan1 - fan2)
        if (x > xTE && Math.atan2(y - yTE, x - xTE) > teUang) d = 0
        return { d, r: d > 0 ? 1 : 0 }
      }
      if (!s.lo) return { d: 0, r: 0 }
      const phi = Math.atan2(y - yLE, x - xLE)
      let d = phi < betaL ? s.a : 0
      if (x > xTE && Math.atan2(y - yTE, x - xTE) < teLang) d = 0
      return { d, r: d > 0 ? 2 : 0 }
    }
    const tick = () => {
      ctx.fillStyle = '#0f172a'; ctx.fillRect(0, 0, W, H)
      // regions shading
      const fill = (pts: number[][], col: string) => { ctx.fillStyle = col; ctx.beginPath(); pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.closePath(); ctx.fill() }
      const far = 900
      fill([[xLE, yLE], [xLE + far * Math.cos(fan2), yLE + far * Math.sin(fan2)], [xTE + far * Math.cos(teUang), yTE + far * Math.sin(teUang)], [xTE, yTE]], 'rgba(56,189,248,0.13)')
      if (s.lo) fill([[xLE, yLE], [xTE, yTE], [xTE + far * Math.cos(teLang), yTE + far * Math.sin(teLang)], [xLE + far * Math.cos(betaL), yLE + far * Math.sin(betaL)]], 'rgba(244,114,182,0.16)')
      // waves
      ctx.lineWidth = 1
      ctx.strokeStyle = 'rgba(56,189,248,0.7)'
      for (let k = 0; k <= 6; k++) ray(xLE, yLE, fan1 + (fan2 - fan1) * k / 6, 500)
      if (s.lo) { ctx.strokeStyle = '#f472b6'; ctx.lineWidth = 2.5; ray(xLE, yLE, betaL, 500) }
      else { ctx.strokeStyle = '#ef4444'; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.arc(xLE - 40, yLE, 45, -1.2, 1.2); ctx.stroke() }
      if (s.teU) { ctx.strokeStyle = 'rgba(244,114,182,0.6)'; ctx.lineWidth = 1.5; ray(xTE, yTE, teUang, 400) }
      if (s.teL) { ctx.strokeStyle = 'rgba(56,189,248,0.5)'; ctx.lineWidth = 1; for (let k = 0; k <= 3; k++) ray(xTE, yTE, teLang - s.a * k / 3 * 0.6, 400) }
      // particles
      for (const p of parts.current) {
        const { d, r } = dirAt(p.x, p.y)
        if (run) {
          const sp = r === 1 ? 2.4 : r === 2 ? 1.6 : 2
          p.x += sp * Math.cos(d); p.y += sp * Math.sin(d)
          if (p.x > W || p.y > H || p.y < 0) { p.x = -Math.random() * 40; p.y = 20 + Math.random() * (H - 40) }
        }
        ctx.fillStyle = r === 1 ? '#38bdf8' : r === 2 ? '#f472b6' : '#cbd5e1'
        ctx.fillRect(p.x, p.y, 2.2, 2.2)
      }
      // plate
      ctx.strokeStyle = '#facc15'; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(xLE, yLE); ctx.lineTo(xTE, yTE); ctx.stroke()
      // pressure bars
      const bx = 520, by = 60, bh = 300, pmax = 4
      ctx.fillStyle = '#1e293b'; ctx.fillRect(bx - 10, by - 30, 200, bh + 60)
      const yv = (v: number) => by + bh - (Math.min(v, pmax) / pmax) * bh
      ctx.strokeStyle = '#475569'; ctx.lineWidth = 1
      for (let v = 0; v <= pmax; v++) { ctx.beginPath(); ctx.moveTo(bx + 20, yv(v)); ctx.lineTo(bx + 185, yv(v)); ctx.stroke(); ctx.fillStyle = '#94a3b8'; ctx.font = '11px monospace'; ctx.fillText(String(v), bx, yv(v) + 4) }
      ctx.strokeStyle = '#e2e8f0'; ctx.setLineDash([4, 3]); ctx.beginPath(); ctx.moveTo(bx + 20, yv(1)); ctx.lineTo(bx + 185, yv(1)); ctx.stroke(); ctx.setLineDash([])
      const bar = (x: number, v: number, c: string) => { ctx.fillStyle = c; const y0 = yv(Math.max(v, 0)); ctx.fillRect(x, y0, 32, by + bh - y0) }
      bar(bx + 30, s.up.pr, '#38bdf8'); bar(bx + 66, Math.max(s.ackU, 0), 'rgba(56,189,248,0.45)')
      if (s.lo) bar(bx + 110, s.lo.pr, '#f472b6')
      bar(bx + 146, s.ackL, 'rgba(244,114,182,0.45)')
      ctx.fillStyle = '#e2e8f0'; ctx.font = '12px sans-serif'
      ctx.fillText('p / p_inf', bx + 60, by - 12)
      ctx.font = '10px sans-serif'; ctx.fillStyle = '#94a3b8'
      ctx.fillText('upper', bx + 45, by + bh + 16); ctx.fillText('lower', bx + 125, by + bh + 16)
      ctx.fillText('solid = shock-exp.  faded = Ackeret', bx - 5, by + bh + 30)
      ctx.fillStyle = '#e2e8f0'; ctx.font = '12px sans-serif'
      ctx.fillText(`M_inf = ${M.toFixed(2)}   alpha = ${aDeg.toFixed(1)} deg`, 12, 20)
      ctx.fillStyle = '#38bdf8'; ctx.fillText('expansion fan (upper)', 12, H - 28)
      ctx.fillStyle = '#f472b6'; ctx.fillText('oblique shock (lower)', 12, H - 10)
      id = requestAnimationFrame(tick)
    }
    id = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(id)
  }, [s, M, aDeg, run])

  const err = s.lo ? (100 * (s.clA - s.clSE)) / s.clSE : NaN
  return (
    <div className="my-6 rounded-lg border border-slate-700 bg-slate-900 p-3 text-sm text-slate-200">
      <canvas ref={ref} width={W} height={H} className="w-full rounded" />
      <div className="mt-3 grid gap-2 sm:grid-cols-2">
        <label className="flex items-center gap-2">M_inf
          <input type="range" min={1.2} max={6} step={0.05} value={M} onChange={(e) => setM(+e.target.value)} className="flex-1" />
          <span className="w-12 font-mono">{M.toFixed(2)}</span></label>
        <label className="flex items-center gap-2">alpha (deg)
          <input type="range" min={0.5} max={40} step={0.5} value={aDeg} onChange={(e) => setADeg(+e.target.value)} className="flex-1" />
          <span className="w-12 font-mono">{aDeg.toFixed(1)}</span></label>
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-4 font-mono text-xs">
        <button onClick={() => setRun(!run)} className="rounded bg-slate-700 px-3 py-1">{run ? 'Pause' : 'Play'}</button>
        <span>beta = {s.lo ? (s.lo.b / D).toFixed(2) : '—'} deg</span>
        <span className="text-sky-400">p_u/p_inf = {s.up.pr.toFixed(3)} (M_u {s.up.M2.toFixed(2)})</span>
        <span className="text-pink-400">p_l/p_inf = {s.lo ? s.lo.pr.toFixed(3) : 'detached'}</span>
        <span>cl SE = {s.lo ? s.clSE.toFixed(4) : '—'}</span>
        <span>cl Ackeret = {s.clA.toFixed(4)}</span>
        <span className={Math.abs(err) > 5 || !s.lo ? 'text-red-400' : 'text-emerald-400'}>{s.lo ? `error ${err.toFixed(2)} %` : 'shock detached: both theories invalid'}</span>
      </div>
    </div>
  )
}
