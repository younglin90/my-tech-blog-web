'use client'

import { useEffect, useRef, useState } from 'react'

const W = 680
const H = 420
const FIN = { x0: 90, y: 70, w: 520, h: 46 }
const PLOT = { x0: 70, y0: 210, w: 560, h: 170 }
const MAXP = 900

// dimensionless pin fin with convective tip: theta/theta_b and conducted flux q(x)/M
function profile(a: number, mL: number, xi: number) {
  const den = Math.cosh(mL) + a * Math.sinh(mL)
  const s = mL - xi
  return { th: (Math.cosh(s) + a * Math.sinh(s)) / den, q: (Math.sinh(s) + a * Math.cosh(s)) / den }
}
const qFin = (a: number, mL: number) => profile(a, mL, 0).q // q_f / sqrt(hPkA) theta_b

function heat(t: number) {
  const r = Math.round(40 + 215 * t), g = Math.round(70 + 80 * t * (1 - t) * 2), b = Math.round(200 * (1 - t) + 30)
  return `rgb(${r},${g},${b})`
}

export function FinHeatLeakLab() {
  const cvRef = useRef<HTMLCanvasElement>(null)
  const [logA, setLogA] = useState(Math.log10(0.025))
  const [mL, setML] = useState(3)
  const [playing, setPlaying] = useState(true)
  const [stats, setStats] = useState({ side: 0, tip: 0 })
  const st = useRef({ x: new Float64Array(MAXP), y: new Float64Array(MAXP), vy: new Float64Array(MAXP), mode: new Uint8Array(MAXP), side: 0, tip: 0, frame: 0 })
  const a = Math.pow(10, logA)
  const cfg = useRef({ a, mL })
  cfg.current = { a, mL }

  useEffect(() => { const s = st.current; s.mode.fill(0); s.side = 0; s.tip = 0 }, [logA, mL])

  useEffect(() => {
    let raf = 0
    const step = () => {
      const { a, mL } = cfg.current
      const s = st.current
      const qf = qFin(a, mL)
      // spawn rate proportional to fin heat rate (normalised so aluminum-like case ~ 6/frame)
      let spawn = Math.min(10, qf * 6)
      for (let i = 0; i < MAXP && spawn > 0; i++) {
        if (s.mode[i]) continue
        if (spawn < 1 && Math.random() > spawn) break
        s.mode[i] = 1; s.x[i] = 0; s.y[i] = (Math.random() - 0.5) * 0.8; s.vy[i] = 0; spawn -= 1
      }
      const dxi = 0.012 * Math.max(mL, 0.5)
      for (let i = 0; i < MAXP; i++) {
        if (s.mode[i] === 1) {
          const p = profile(a, mL, s.x[i])
          const pEsc = Math.min(1, (p.th / Math.max(p.q, 1e-9)) * dxi) // lateral loss / remaining flux
          if (Math.random() < pEsc) { s.mode[i] = 2; s.vy[i] = s.y[i] >= 0 ? 1 : -1; s.side++ }
          else { s.x[i] += dxi; if (s.x[i] >= mL) { s.mode[i] = 3; s.x[i] = mL; s.vy[i] = (Math.random() - 0.5) * 0.6; s.tip++ } }
        } else if (s.mode[i] === 2) {
          s.y[i] += s.vy[i] * 0.06; if (Math.abs(s.y[i]) > 3) s.mode[i] = 0
        } else if (s.mode[i] === 3) {
          s.x[i] += 0.03 * Math.max(mL, 0.5); s.y[i] += s.vy[i] * 0.05; if (s.x[i] > mL * 1.15) s.mode[i] = 0
        }
      }
      draw()
      if (++s.frame % 12 === 0) setStats({ side: s.side, tip: s.tip })
      raf = requestAnimationFrame(step)
    }
    const draw = () => {
      const cv = cvRef.current; if (!cv) return
      const ctx = cv.getContext('2d'); if (!ctx) return
      const { a, mL } = cfg.current
      const s = st.current
      ctx.fillStyle = '#0b1220'; ctx.fillRect(0, 0, W, H)
      // wall
      ctx.fillStyle = '#7f1d1d'; ctx.fillRect(40, 20, 50, 150)
      ctx.fillStyle = '#fecaca'; ctx.font = '12px sans-serif'; ctx.fillText('base', 48, 186); ctx.fillText('θ_b', 54, 200)
      // fin colored by theta
      const n = 80
      for (let j = 0; j < n; j++) {
        const xi = ((j + 0.5) / n) * mL
        ctx.fillStyle = heat(profile(a, mL, xi).th)
        ctx.fillRect(FIN.x0 + (j / n) * FIN.w, FIN.y, FIN.w / n + 1, FIN.h)
      }
      ctx.strokeStyle = '#cbd5e1'; ctx.strokeRect(FIN.x0, FIN.y, FIN.w, FIN.h)
      // particles
      for (let i = 0; i < MAXP; i++) {
        if (!s.mode[i]) continue
        const px = FIN.x0 + (s.x[i] / mL) * FIN.w
        const py = FIN.y + FIN.h / 2 + s.y[i] * (FIN.h / 2)
        ctx.fillStyle = s.mode[i] === 1 ? '#fde68a' : s.mode[i] === 2 ? '#38bdf8' : '#f472b6'
        ctx.fillRect(px - 1.5, py - 1.5, 3, 3)
      }
      ctx.fillStyle = '#94a3b8'; ctx.fillText('air  T∞  (h)', FIN.x0 + FIN.w - 70, 30)
      ctx.fillText('yellow: conducted   blue: lost through side   pink: lost through tip', FIN.x0, 160)
      // plot: theta profile and q(mL) curve
      const { x0, y0, w, h } = PLOT
      ctx.strokeStyle = '#475569'; ctx.strokeRect(x0, y0, w / 2 - 20, h); ctx.strokeRect(x0 + w / 2 + 20, y0, w / 2 - 20, h)
      const pw = w / 2 - 20
      ctx.strokeStyle = '#fbbf24'; ctx.lineWidth = 2; ctx.beginPath()
      for (let j = 0; j <= 60; j++) { const xi = (j / 60) * mL; const yy = y0 + h - profile(a, mL, xi).th * h; j ? ctx.lineTo(x0 + (j / 60) * pw, yy) : ctx.moveTo(x0, yy) }
      ctx.stroke()
      ctx.fillStyle = '#cbd5e1'; ctx.fillText('θ/θ_b along fin (x/L)', x0 + 6, y0 + 14); ctx.fillText('1', x0 - 12, y0 + 6); ctx.fillText('0', x0 - 12, y0 + h)
      // q vs mL
      const qx0 = x0 + w / 2 + 20, qmax = Math.max(1.2, 1.1 / Math.max(a, 0.2), a * 1.2)
      ctx.strokeStyle = '#34d399'; ctx.beginPath()
      for (let j = 0; j <= 100; j++) { const l = (j / 100) * 5; const yy = y0 + h - Math.min(1, qFin(a, l) / qmax) * h; j ? ctx.lineTo(qx0 + (j / 100) * pw, yy) : ctx.moveTo(qx0, yy) }
      ctx.stroke()
      // bare-base line (q_bare / M = a)
      ctx.setLineDash([5, 4]); ctx.strokeStyle = '#f87171'; ctx.beginPath()
      const yb = y0 + h - Math.min(1, a / qmax) * h; ctx.moveTo(qx0, yb); ctx.lineTo(qx0 + pw, yb); ctx.stroke(); ctx.setLineDash([])
      const cx = qx0 + (mL / 5) * pw, cy = y0 + h - Math.min(1, qFin(a, mL) / qmax) * h
      ctx.fillStyle = '#34d399'; ctx.beginPath(); ctx.arc(cx, cy, 5, 0, 7); ctx.fill()
      ctx.fillStyle = '#cbd5e1'; ctx.fillText('q_fin vs mL (0…5)', qx0 + 6, y0 + 14)
      ctx.fillStyle = '#f87171'; ctx.fillText('no fin', qx0 + pw - 44, yb - 4)
      ctx.lineWidth = 1
    }
    if (playing) raf = requestAnimationFrame(step); else draw()
    return () => cancelAnimationFrame(raf)
  }, [playing, logA, mL])

  const eps = qFin(a, mL) / a
  const biR = 2 * a * a
  const total = Math.max(1, stats.side + stats.tip)
  return (
    <div style={{ border: '1px solid #334155', borderRadius: 12, padding: 12, margin: '1.5rem 0', background: '#0b1220', color: '#e2e8f0' }}>
      <canvas ref={cvRef} width={W} height={H} style={{ width: '100%', height: 'auto', display: 'block', borderRadius: 8 }} />
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(200px,1fr))', gap: 10, marginTop: 10, fontSize: 14 }}>
        <label>
          a = h/(mk) = {a.toFixed(3)}
          <input type="range" min={-2} max={0.5} step={0.01} value={logA} onChange={(e) => setLogA(Number(e.target.value))} style={{ width: '100%' }} />
        </label>
        <label>
          mL = {mL.toFixed(2)}
          <input type="range" min={0.1} max={5} step={0.05} value={mL} onChange={(e) => setML(Number(e.target.value))} style={{ width: '100%' }} />
        </label>
      </div>
      <div style={{ display: 'flex', gap: 8, marginTop: 8, flexWrap: 'wrap', alignItems: 'center', fontSize: 13 }}>
        <button onClick={() => setPlaying((v) => !v)}>{playing ? 'Pause' : 'Play'}</button>
        <button onClick={() => setLogA(Math.log10(0.025))}>aluminum (a=0.025)</button>
        <button onClick={() => setLogA(0)}>a = 1</button>
        <button onClick={() => setLogA(Math.log10(2))}>a = 2</button>
        <span>effectiveness ε = {eps.toFixed(3)}</span>
        <span>tip share = {((100 * stats.tip) / total).toFixed(1)}%</span>
        <span style={{ color: biR < 0.1 ? '#34d399' : '#f87171' }}>Bi_r = hr/k = 2a² = {biR.toFixed(4)} {biR < 0.1 ? '(1D model OK)' : '(1D model invalid)'}</span>
      </div>
    </div>
  )
}
