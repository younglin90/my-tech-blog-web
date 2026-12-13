'use client'
import { useEffect, useRef, useState } from 'react'

const W = 720
const H = 420
const CD = Math.PI / (1.37 * 1.37)
const CB = 3.44
// view window in x/d, y/d
const X0 = -3
const X1 = 34
const Y0 = 0
const Y1 = 36
const PL = 46
const PB = 34
const PW = W - PL - 14
const PH = H - PB - 14
const sx = (x: number) => PL + ((x - X0) / (X1 - X0)) * PW
const sy = (y: number) => H - PB - ((y - Y0) / (Y1 - Y0)) * PH

type Parcel = { X: number; Y: number; U: number; V: number; tau: number; kind: 0 | 1 | 2; life: number; ph: number }

function trajectory(q: number, r: number) {
  const k = (2 * CD) / (Math.PI * r)
  const vj = Math.sqrt(q / r)
  const tb = CB * Math.sqrt(r)
  const n = 600
  const dt = tb / n
  let U = 0
  let X = 0
  const pts: [number, number][] = [[0, 0]]
  for (let i = 1; i <= n; i++) {
    const Un = U + dt * k * (1 - U) * (1 - U)
    X += 0.5 * dt * (U + Un)
    U = Un
    pts.push([X, vj * i * dt])
  }
  return { pts, k, vj, tb, Ub: U }
}

export function JetColumnBreakupLab() {
  const [q, setQ] = useState(20)
  const [r, setR] = useState(200)
  const [surface, setSurface] = useState(true)
  const [showCorr, setShowCorr] = useState(true)
  const [playing, setPlaying] = useState(true)
  const [info, setInfo] = useState({ xb: 0, yb: 0, n: 0 })
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const parts = useRef<Parcel[]>([])
  const playRef = useRef(playing)
  playRef.current = playing
  const cfg = useRef({ q, r, surface, showCorr })
  cfg.current = { q, r, surface, showCorr }

  useEffect(() => {
    parts.current = []
  }, [q, r])

  useEffect(() => {
    let raf = 0
    let frame = 0
    let spawn = 0
    const draw = () => {
      const cv = canvasRef.current
      const ctx = cv?.getContext('2d')
      if (!cv || !ctx) {
        raf = requestAnimationFrame(draw)
        return
      }
      const { q, r, surface, showCorr } = cfg.current
      const T = trajectory(q, r)
      const dtau = T.tb / 110
      const kDrop = T.k * 6
      if (playRef.current) {
        spawn += 1
        if (spawn % 2 === 0) parts.current.push({ X: 0, Y: 0, U: 0, V: T.vj, tau: 0, kind: 0, life: 0, ph: Math.random() * 6.28 })
        const add: Parcel[] = []
        for (const p of parts.current) {
          const sub = 4
          for (let s = 0; s < sub; s++) {
            const h = dtau / sub
            if (p.kind === 0) {
              p.U += h * T.k * (1 - p.U) * (1 - p.U)
              p.X += h * p.U
              p.Y += h * p.V
              p.tau += h
              if (p.tau >= T.tb) p.kind = 1
            } else {
              const wx = 1 - p.U
              const wy = -p.V
              const wm = Math.hypot(wx, wy)
              p.U += h * kDrop * wm * wx
              p.V += h * kDrop * wm * wy
              p.X += h * p.U
              p.Y += h * p.V
              p.life += h / T.tb
            }
          }
          if (surface && p.kind === 0 && p.tau > 0.15 * T.tb && Math.random() < 0.05)
            add.push({ X: p.X + 0.3, Y: p.Y, U: p.U, V: p.V * 0.7, tau: p.tau, kind: 2, life: 0, ph: 0 })
        }
        parts.current = parts.current.concat(add).filter((p) => p.X < X1 + 2 && p.Y < Y1 + 2 && p.life < 3)
      }
      frame++

      ctx.fillStyle = '#0b1220'
      ctx.fillRect(0, 0, W, H)
      // crossflow arrows
      ctx.strokeStyle = 'rgba(148,163,184,0.25)'
      ctx.lineWidth = 1
      for (let j = 1; j < 7; j++) {
        const y = sy((j / 7) * Y1)
        const off = ((frame * 2) % 80) - 80
        for (let x = PL + off; x < W; x += 80) {
          ctx.beginPath()
          ctx.moveTo(x, y)
          ctx.lineTo(x + 26, y)
          ctx.lineTo(x + 20, y - 4)
          ctx.moveTo(x + 26, y)
          ctx.lineTo(x + 20, y + 4)
          ctx.stroke()
        }
      }
      // axes
      ctx.strokeStyle = '#64748b'
      ctx.beginPath()
      ctx.moveTo(PL, sy(0))
      ctx.lineTo(W - 14, sy(0))
      ctx.moveTo(PL, sy(0))
      ctx.lineTo(PL, 14)
      ctx.stroke()
      ctx.fillStyle = '#94a3b8'
      ctx.font = '11px sans-serif'
      for (let x = 0; x <= 30; x += 5) ctx.fillText(String(x), sx(x) - 4, sy(0) + 14)
      for (let y = 0; y <= 35; y += 5) ctx.fillText(String(y), PL - 22, sy(y) + 4)
      ctx.fillText('x/d (crossflow →)', W - 120, sy(0) + 28)
      ctx.save()
      ctx.translate(12, 150)
      ctx.rotate(-Math.PI / 2)
      ctx.fillText('y/d (penetration)', 0, 0)
      ctx.restore()
      // nozzle
      ctx.fillStyle = '#475569'
      ctx.fillRect(sx(-0.5), sy(0), sx(0.5) - sx(-0.5), 8)
      // correlation
      if (showCorr) {
        ctx.strokeStyle = '#fbbf24'
        ctx.setLineDash([5, 4])
        ctx.beginPath()
        for (let i = 0; i <= 100; i++) {
          const x = (i / 100) * X1
          const y = 1.37 * Math.sqrt(q * x)
          if (i === 0) ctx.moveTo(sx(x), sy(y))
          else ctx.lineTo(sx(x), sy(Math.min(y, Y1 + 3)))
        }
        ctx.stroke()
        ctx.setLineDash([])
      }
      // intact column centerline (model)
      ctx.strokeStyle = 'rgba(56,189,248,0.45)'
      ctx.lineWidth = 6
      ctx.beginPath()
      T.pts.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(sx(x), sy(y)) : ctx.lineTo(sx(x), sy(y))))
      ctx.stroke()
      ctx.lineWidth = 1
      // parcels
      for (const p of parts.current) {
        if (p.kind === 0) {
          const wave = Math.sin(p.tau * (12 / T.tb) * 6.28 + p.ph) * 0.15
          ctx.fillStyle = '#38bdf8'
          ctx.beginPath()
          ctx.arc(sx(p.X + wave), sy(p.Y), 4, 0, 6.29)
          ctx.fill()
        } else if (p.kind === 1) {
          ctx.fillStyle = `rgba(244,114,182,${Math.max(0.15, 1 - p.life / 3)})`
          ctx.beginPath()
          ctx.arc(sx(p.X), sy(p.Y), 2.6, 0, 6.29)
          ctx.fill()
        } else {
          ctx.fillStyle = `rgba(167,243,208,${Math.max(0.1, 0.9 - p.life / 2)})`
          ctx.fillRect(sx(p.X), sy(p.Y), 2, 2)
        }
      }
      // breakup point
      const [xb, yb] = T.pts[T.pts.length - 1]
      ctx.strokeStyle = '#f472b6'
      ctx.lineWidth = 2
      ctx.beginPath()
      ctx.arc(sx(xb), sy(yb), 9, 0, 6.29)
      ctx.stroke()
      ctx.setLineDash([3, 3])
      ctx.beginPath()
      ctx.moveTo(sx(xb), sy(yb))
      ctx.lineTo(sx(xb), sy(0))
      ctx.stroke()
      ctx.setLineDash([])
      ctx.lineWidth = 1
      ctx.fillStyle = '#f472b6'
      ctx.fillText(`column breakup  x_b/d=${xb.toFixed(2)}, y_b/d=${yb.toFixed(1)}`, Math.min(sx(xb) + 12, W - 250), sy(yb) - 10)
      // legend
      ctx.fillStyle = '#38bdf8'
      ctx.fillText('● intact column (drag model)', PL + 230, 26)
      ctx.fillStyle = '#f472b6'
      ctx.fillText('● fragments after column breakup', PL + 230, 42)
      ctx.fillStyle = '#a7f3d0'
      ctx.fillText('■ surface-stripped droplets', PL + 230, 58)
      ctx.fillStyle = '#fbbf24'
      ctx.fillText('- - y/d = 1.37 √(q x/d)', PL + 230, 74)

      if (frame % 12 === 0) setInfo({ xb, yb, n: parts.current.length })
      raf = requestAnimationFrame(draw)
    }
    raf = requestAnimationFrame(draw)
    return () => cancelAnimationFrame(raf)
  }, [])

  return (
    <div className="my-6 rounded-lg border border-slate-700 bg-slate-900 p-3 text-sm text-slate-200">
      <canvas ref={canvasRef} width={W} height={H} className="h-auto w-full rounded" />
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <label className="block">
          Momentum flux ratio q = ρ_l v_j² / (ρ_g u_g²): <b>{q}</b>
          <input type="range" min={2} max={80} step={1} value={q} onChange={(e) => setQ(+e.target.value)} className="w-full" />
        </label>
        <label className="block">
          Density ratio ρ_l/ρ_g: <b>{r}</b>
          <input type="range" min={20} max={1000} step={10} value={r} onChange={(e) => setR(+e.target.value)} className="w-full" />
        </label>
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-3">
        <button className="rounded bg-sky-700 px-3 py-1" onClick={() => setPlaying((p) => !p)}>
          {playing ? 'Pause' : 'Play'}
        </button>
        <button className="rounded bg-slate-700 px-3 py-1" onClick={() => (parts.current = [])}>
          Reset
        </button>
        <label>
          <input type="checkbox" checked={surface} onChange={(e) => setSurface(e.target.checked)} /> surface stripping
        </label>
        <label>
          <input type="checkbox" checked={showCorr} onChange={(e) => setShowCorr(e.target.checked)} /> 1.37√(q x/d) curve
        </label>
      </div>
      <p className="mt-2 font-mono text-xs text-slate-300">
        x_b/d = {info.xb.toFixed(2)} · y_b/d = {info.yb.toFixed(2)} · y_b/(d√q) = {(info.yb / Math.sqrt(q)).toFixed(2)} · parcels = {info.n}
      </p>
    </div>
  )
}
