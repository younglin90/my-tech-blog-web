'use client'

import { useEffect, useRef, useState } from 'react'

const W = 680
const H = 420
type Shape = 'rect' | 'ibeam'

// section geometry in mm: y = height direction, z = width direction
function props(shape: Shape, aspect: number) {
  if (shape === 'rect') {
    const B = 20, Hh = 20 * aspect
    return { B, H: Hh, Iz: (B * Hh ** 3) / 12, Iy: (Hh * B ** 3) / 12, tf: 0, tw: 0 }
  }
  const B = 60, Hh = 30 * aspect, tf = 6, tw = 4
  const Iz = (B * Hh ** 3) / 12 - ((B - tw) * (Hh - 2 * tf) ** 3) / 12
  const Iy = (2 * tf * B ** 3) / 12 + ((Hh - 2 * tf) * tw ** 3) / 12
  return { B, H: Hh, Iz, Iy, tf, tw }
}

function color(s: number) {
  // s in [-1,1]: blue = compression, red = tension
  const a = Math.min(1, Math.abs(s))
  return s >= 0 ? `rgb(${60 + 190 * a},${70 - 20 * a},${80 - 40 * a})` : `rgb(${50 - 20 * a},${90 + 60 * a},${110 + 140 * a})`
}

export function BeamTiltNeutralAxisLab() {
  const cvRef = useRef<HTMLCanvasElement>(null)
  const [shape, setShape] = useState<Shape>('rect')
  const [aspect, setAspect] = useState(4)
  const [theta, setTheta] = useState(5)
  const [wobble, setWobble] = useState(false)
  const [info, setInfo] = useState({ th: 5, beta: 0, ratio: 1, ratioI: 12 })
  const st = useRef({ t: 0, th: 5 })

  useEffect(() => {
    const cv = cvRef.current
    if (!cv) return
    const ctx = cv.getContext('2d')!
    let raf = 0, frame = 0
    const p = props(shape, aspect)
    const loop = () => {
      frame++
      const s = st.current
      s.t += 1 / 60
      s.th = wobble ? theta * Math.sin(s.t * 1.6) : theta
      const th = (s.th * Math.PI) / 180
      const Mz = Math.cos(th), My = Math.sin(th)
      // sigma(y,z) = My z / Iy - Mz y / Iz (tension positive, load pushes down)
      const sig = (y: number, z: number) => (My * z) / p.Iy - (Mz * y) / p.Iz
      const s0 = (p.H / 2) / p.Iz
      const smax = Math.max(...[[1, 1], [1, -1], [-1, 1], [-1, -1]].map(([a, b]) => Math.abs(sig((a * p.H) / 2, (b * p.B) / 2))))
      const beta = Math.atan2(My / p.Iy, Mz / p.Iz) // NA angle from z-axis
      ctx.fillStyle = '#0b1220'
      ctx.fillRect(0, 0, W, H)

      // ---- left: cross-section with stress colours
      const cx = 200, cy = 215
      const sc = 300 / Math.max(p.H, p.B * 1.4)
      const inside = (y: number, z: number) => shape === 'rect' || Math.abs(y) >= p.H / 2 - p.tf || Math.abs(z) <= p.tw / 2
      const N = 70
      for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
        const y = p.H / 2 - ((i + 0.5) / N) * p.H, z = -p.B / 2 + ((j + 0.5) / N) * p.B
        if (!inside(y, z)) continue
        ctx.fillStyle = color(sig(y, z) / smax)
        ctx.fillRect(cx + (-p.B / 2 + (j / N) * p.B) * sc, cy - (p.H / 2 - (i / N) * p.H) * sc, (p.B / N) * sc + 1, (p.H / N) * sc + 1)
      }
      // neutral axis line
      const L = 220
      ctx.strokeStyle = '#facc15'; ctx.lineWidth = 2; ctx.setLineDash([6, 4])
      ctx.beginPath(); ctx.moveTo(cx - L * Math.cos(beta), cy + L * Math.sin(beta)); ctx.lineTo(cx + L * Math.cos(beta), cy - L * Math.sin(beta)); ctx.stroke()
      ctx.setLineDash([])
      // load arrow (theta from vertical, toward +z side)
      const arr = (ang: number, len: number, col: string, label: string) => {
        const dx = Math.sin(ang) * len, dy = Math.cos(ang) * len
        ctx.strokeStyle = col; ctx.fillStyle = col; ctx.lineWidth = 3
        ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + dx, cy + dy); ctx.stroke()
        const a = Math.atan2(dy, dx)
        ctx.beginPath(); ctx.moveTo(cx + dx, cy + dy)
        ctx.lineTo(cx + dx - 12 * Math.cos(a - 0.4), cy + dy - 12 * Math.sin(a - 0.4))
        ctx.lineTo(cx + dx - 12 * Math.cos(a + 0.4), cy + dy - 12 * Math.sin(a + 0.4)); ctx.fill()
        ctx.font = '13px sans-serif'; ctx.fillText(label, cx + dx + 6, cy + dy + 4)
      }
      arr(th, 120, '#e2e8f0', 'load P')
      // deflection is perpendicular to NA (direction of curvature vector)
      const dAng = beta
      arr(dAng, 90, '#22d3ee', 'deflection')
      ctx.fillStyle = '#94a3b8'; ctx.font = '12px sans-serif'
      ctx.fillText('red = tension, blue = compression, dashed = neutral axis', 20, 400)

      // ---- right: beta vs theta and stress ratio curve
      const gx = 410, gy = 40, gw = 240, gh = 150
      ctx.strokeStyle = '#475569'; ctx.lineWidth = 1; ctx.strokeRect(gx, gy, gw, gh)
      ctx.fillStyle = '#94a3b8'; ctx.fillText('NA angle beta vs load angle theta (deg)', gx, gy - 8)
      const r = p.Iz / p.Iy
      ctx.strokeStyle = '#facc15'; ctx.lineWidth = 2; ctx.beginPath()
      for (let k = 0; k <= 90; k++) { const b = (Math.atan(r * Math.tan((k * Math.PI) / 180 * 0.9999)) * 180) / Math.PI; const X = gx + (k / 90) * gw, Y = gy + gh - (b / 90) * gh; k ? ctx.lineTo(X, Y) : ctx.moveTo(X, Y) }
      ctx.stroke()
      ctx.strokeStyle = '#64748b'; ctx.setLineDash([3, 3]); ctx.beginPath(); ctx.moveTo(gx, gy + gh); ctx.lineTo(gx + gw, gy); ctx.stroke(); ctx.setLineDash([])
      const thd = Math.abs(s.th), bd = Math.abs((beta * 180) / Math.PI)
      ctx.fillStyle = '#f87171'; ctx.beginPath(); ctx.arc(gx + (thd / 90) * gw, gy + gh - (bd / 90) * gh, 5, 0, 7); ctx.fill()
      ctx.fillStyle = '#94a3b8'; ctx.fillText('0', gx - 10, gy + gh + 12); ctx.fillText('90', gx + gw - 10, gy + gh + 12); ctx.fillText('beta = theta', gx + gw - 75, gy + 30)

      const hy = 250, hh = 120
      ctx.strokeStyle = '#475569'; ctx.strokeRect(gx, hy, gw, hh)
      ctx.fillStyle = '#94a3b8'; ctx.fillText('sigma_max / sigma_0 vs theta', gx, hy - 8)
      const ymax = Math.max(2, 1 + r * (p.B / p.H)) * 1.05
      ctx.strokeStyle = '#f472b6'; ctx.lineWidth = 2; ctx.beginPath()
      for (let k = 0; k <= 90; k++) { const t = (k * Math.PI) / 180; const v = Math.cos(t) + r * (p.B / p.H) * Math.sin(t); const X = gx + (k / 90) * gw, Y = hy + hh - (v / ymax) * hh; k ? ctx.lineTo(X, Y) : ctx.moveTo(X, Y) }
      ctx.stroke()
      ctx.fillStyle = '#f87171'; ctx.beginPath(); ctx.arc(gx + (thd / 90) * gw, hy + hh - (smax / s0 / ymax) * hh, 5, 0, 7); ctx.fill()
      ctx.fillStyle = '#94a3b8'; ctx.fillText(`max ${ymax.toFixed(1)}`, gx + 4, hy + 14)

      if (frame % 12 === 0) setInfo({ th: s.th, beta: (beta * 180) / Math.PI, ratio: smax / s0, ratioI: r })
      raf = requestAnimationFrame(loop)
    }
    raf = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(raf)
  }, [shape, aspect, theta, wobble])

  const btn = { padding: '6px 10px', borderRadius: 6, background: '#1e293b', color: '#e2e8f0', border: '1px solid #475569' }
  return (
    <div style={{ border: '1px solid #334155', borderRadius: 12, padding: 12, margin: '1.5rem 0', background: '#0b1220', color: '#e2e8f0' }}>
      <canvas ref={cvRef} width={W} height={H} style={{ width: '100%', height: 'auto', display: 'block', borderRadius: 8 }} />
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(160px,1fr))', gap: 10, marginTop: 10, fontSize: 14 }}>
        <label>load tilt theta: {theta.toFixed(1)} deg
          <input type="range" min={0} max={90} step={0.5} value={theta} onChange={(e) => setTheta(Number(e.target.value))} style={{ width: '100%' }} />
        </label>
        <label>depth / width H/B: {aspect.toFixed(1)}
          <input type="range" min={1} max={8} step={0.5} value={aspect} onChange={(e) => setAspect(Number(e.target.value))} style={{ width: '100%' }} />
        </label>
        <div style={{ display: 'flex', gap: 6, alignItems: 'end' }}>
          <button style={{ ...btn, borderColor: shape === 'rect' ? '#facc15' : '#475569' }} onClick={() => setShape('rect')}>rectangle</button>
          <button style={{ ...btn, borderColor: shape === 'ibeam' ? '#facc15' : '#475569' }} onClick={() => setShape('ibeam')}>I-beam</button>
          <button style={btn} onClick={() => setWobble((w) => !w)}>{wobble ? 'Stop wobble' : 'Wobble ±theta'}</button>
        </div>
      </div>
      <div style={{ marginTop: 8, fontFamily: 'monospace', fontSize: 13, color: '#cbd5e1' }}>
        theta = {info.th.toFixed(1)}°  |  beta (neutral axis) = {info.beta.toFixed(1)}°  |  Iz/Iy = {info.ratioI.toFixed(2)}  |  sigma_max/sigma_0 = {info.ratio.toFixed(3)}
      </div>
    </div>
  )
}
