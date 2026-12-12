'use client'
import { useEffect, useRef, useState } from 'react'

const G = 1.4
const W = 720
const H = 420

type Star = { ps: number; rhos: number; shock: boolean; S: number; head: number; tail: number; a: number; Ms: number }

function waveF(p: number, rho: number, pk: number) {
  const a = Math.sqrt((G * pk) / rho)
  if (p > pk) {
    const A = 2 / ((G + 1) * rho)
    const B = ((G - 1) / (G + 1)) * pk
    return (p - pk) * Math.sqrt(A / (p + B))
  }
  return ((2 * a) / (G - 1)) * (Math.pow(p / pk, (G - 1) / (2 * G)) - 1)
}

function pistonStar(rho: number, u: number, p: number, us: number): Star {
  let lo = 1e-10
  let hi = 1e4
  for (let i = 0; i < 120; i++) {
    const m = 0.5 * (lo + hi)
    if (u + waveF(m, rho, p) < us) lo = m
    else hi = m
  }
  const ps = 0.5 * (lo + hi)
  const a = Math.sqrt((G * p) / rho)
  if (ps > p) {
    const r = ps / p
    const rhos = (rho * (r + (G - 1) / (G + 1))) / (((G - 1) / (G + 1)) * r + 1)
    const Ms = Math.sqrt(((G + 1) / (2 * G)) * r + (G - 1) / (2 * G))
    return { ps, rhos, shock: true, S: u + a * Ms, head: 0, tail: 0, a, Ms }
  }
  const rhos = rho * Math.pow(ps / p, 1 / G)
  const as = Math.sqrt((G * ps) / rhos)
  return { ps, rhos, shock: false, S: 0, head: u + a, tail: us + as, a, Ms: NaN }
}

// exact gas state at (x,t) for x right of the wall (x > us t)
function sample(x: number, t: number, rho: number, u: number, p: number, us: number, st: Star) {
  if (t <= 0) return { r: rho, v: u, pr: p }
  const xi = x / t
  if (st.shock) return xi < st.S ? { r: st.rhos, v: us, pr: st.ps } : { r: rho, v: u, pr: p }
  if (xi >= st.head) return { r: rho, v: u, pr: p }
  if (xi <= st.tail) return { r: st.rhos, v: us, pr: st.ps }
  const v = (2 / (G + 1)) * (-st.a + ((G - 1) / 2) * u + xi)
  const c = (2 / (G + 1)) * (st.a - ((G - 1) / 2) * (u - xi))
  const r = rho * Math.pow(c / st.a, 2 / (G - 1))
  return { r, v, pr: p * Math.pow(c / st.a, (2 * G) / (G - 1)) }
}

export function PistonWallWaveLab() {
  const [us, setUs] = useState(1.0)
  const [ug, setUg] = useState(0.0)
  const [playing, setPlaying] = useState(true)
  const [info, setInfo] = useState({ t: 0, uw: 0 })
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const tRef = useRef(0)
  const partRef = useRef<number[]>([])
  const playRef = useRef(playing)
  playRef.current = playing

  const reset = () => {
    tRef.current = 0
    partRef.current = Array.from({ length: 40 }, (_, i) => 0.02 + (i / 40) * 1.0)
  }

  useEffect(() => {
    reset()
  }, [us, ug])

  useEffect(() => {
    let raf = 0
    let frame = 0
    const TMAX = 0.5
    const xmin = -0.3
    const xmax = 2.0
    const loop = () => {
      const ctx = canvasRef.current?.getContext('2d')
      const st = pistonStar(1, ug, 1, us)
      if (playRef.current && tRef.current < TMAX) {
        const dt = 0.0025
        const t0 = tRef.current
        partRef.current = partRef.current.map((x) => {
          const wall = us * t0
          if (x <= wall) return wall + 1e-4
          return x + dt * sample(x, t0, 1, ug, 1, us, st).v
        })
        tRef.current = Math.min(TMAX, t0 + dt)
      }
      const t = tRef.current
      if (ctx) {
        ctx.fillStyle = '#0f172a'
        ctx.fillRect(0, 0, W, H)
        const X = (x: number) => 50 + ((x - xmin) / (xmax - xmin)) * (W - 70)
        // ---- top: 1D strip with solid (alpha=0) and gas (alpha=1)
        const y0 = 30
        const hS = 60
        const wall = us * t
        for (let i = 0; i < 230; i++) {
          const x = xmin + ((i + 0.5) / 230) * (xmax - xmin)
          if (x < wall) {
            ctx.fillStyle = '#64748b'
          } else {
            const s = sample(x - 0, t, 1, ug, 1, us, st)
            const k = Math.max(0, Math.min(1, Math.log(s.pr) / Math.log(30) * 0.5 + 0.5))
            ctx.fillStyle = `rgb(${Math.round(40 + 215 * k)},${Math.round(90 + 40 * (1 - Math.abs(k - 0.5) * 2))},${Math.round(255 - 215 * k)})`
          }
          ctx.fillRect(X(x), y0, (W - 70) / 230 + 1, hS)
        }
        ctx.fillStyle = '#e2e8f0'
        for (const x of partRef.current) {
          ctx.beginPath()
          ctx.arc(X(x), y0 + hS / 2 + ((x * 997) % 1 - 0.5) * 40, 2.5, 0, Math.PI * 2)
          ctx.fill()
        }
        ctx.strokeStyle = '#fbbf24'
        ctx.lineWidth = 3
        ctx.beginPath()
        ctx.moveTo(X(wall), y0 - 6)
        ctx.lineTo(X(wall), y0 + hS + 6)
        ctx.stroke()
        ctx.font = '12px monospace'
        ctx.fillStyle = '#cbd5e1'
        ctx.fillText('solid (α=0)', 52, y0 - 10)
        ctx.fillText('gas (α=1)  color = log p', X(wall) + 8, y0 - 10)
        // ---- bottom: x-t diagram
        const top = 120
        const bot = H - 30
        const T = (tt: number) => bot - (tt / TMAX) * (bot - top)
        ctx.strokeStyle = '#475569'
        ctx.lineWidth = 1
        ctx.strokeRect(X(xmin), top, X(xmax) - X(xmin), bot - top)
        ctx.fillStyle = 'rgba(100,116,139,0.35)'
        ctx.beginPath()
        ctx.moveTo(X(xmin), bot)
        ctx.lineTo(X(0), bot)
        ctx.lineTo(X(us * TMAX), top)
        ctx.lineTo(X(xmin), top)
        ctx.fill()
        ctx.strokeStyle = '#fbbf24'
        ctx.lineWidth = 2.5
        ctx.beginPath()
        ctx.moveTo(X(0), bot)
        ctx.lineTo(X(us * TMAX), top)
        ctx.stroke()
        if (st.shock) {
          ctx.strokeStyle = '#f87171'
          ctx.beginPath()
          ctx.moveTo(X(0), bot)
          ctx.lineTo(X(st.S * TMAX), top)
          ctx.stroke()
        } else {
          ctx.strokeStyle = '#60a5fa'
          ctx.lineWidth = 1
          for (let k = 0; k <= 8; k++) {
            const sp = st.tail + ((st.head - st.tail) * k) / 8
            ctx.beginPath()
            ctx.moveTo(X(0), bot)
            ctx.lineTo(X(sp * TMAX), top)
            ctx.stroke()
          }
        }
        ctx.strokeStyle = '#e2e8f0'
        ctx.setLineDash([4, 4])
        ctx.beginPath()
        ctx.moveTo(X(xmin), T(t))
        ctx.lineTo(X(xmax), T(t))
        ctx.stroke()
        ctx.setLineDash([])
        ctx.fillStyle = '#cbd5e1'
        ctx.fillText('x', X(xmax) - 10, bot + 18)
        ctx.fillText('t', 30, top + 10)
        ctx.fillText('0', X(0) - 4, bot + 18)
        ctx.fillText(`t = ${t.toFixed(3)}`, 56, top + 16)
        ctx.fillStyle = '#fbbf24'
        ctx.fillText(`wall dx/dt = u_s = ${us.toFixed(2)}`, X(xmin) + 8, top + 34)
        ctx.fillStyle = st.shock ? '#f87171' : '#60a5fa'
        ctx.fillText(st.shock ? `shock S = ${st.S.toFixed(3)}, Ms = ${st.Ms.toFixed(2)}` : `rarefaction fan [${st.tail.toFixed(2)}, ${st.head.toFixed(2)}]`, X(xmin) + 8, top + 52)
      }
      if (++frame % 12 === 0) {
        const w = us * t + 1e-6
        setInfo({ t, uw: sample(w + 1e-6, Math.max(t, 1e-6), 1, ug, 1, us, st).v })
      }
      raf = requestAnimationFrame(loop)
    }
    raf = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(raf)
  }, [us, ug])

  const st = pistonStar(1, ug, 1, us)
  return (
    <div className="my-6 rounded-lg border border-slate-700 bg-slate-900 p-4 text-slate-200">
      <canvas ref={canvasRef} width={W} height={H} className="w-full max-w-full rounded" />
      <div className="mt-3 flex flex-wrap gap-2 text-sm">
        <button className="rounded bg-sky-700 px-3 py-1" onClick={() => setPlaying((p) => !p)}>{playing ? 'Pause' : 'Play'}</button>
        <button className="rounded bg-slate-700 px-3 py-1" onClick={reset}>Reset</button>
        {([['RP1', 1, 0], ['RP2', -1, 0], ['RP3', 3, -1]] as const).map(([n, a, b]) => (
          <button key={n} className="rounded bg-slate-700 px-3 py-1" onClick={() => { setUs(a); setUg(b) }}>{n}</button>
        ))}
      </div>
      <div className="mt-3 grid gap-3 text-sm sm:grid-cols-2">
        <label className="flex flex-col gap-1">solid velocity u_s = {us.toFixed(2)}
          <input type="range" min={-2} max={4} step={0.05} value={us} onChange={(e) => setUs(+e.target.value)} />
        </label>
        <label className="flex flex-col gap-1">initial gas velocity u = {ug.toFixed(2)} (ρ = 1, p = 1, γ = 1.4)
          <input type="range" min={-1.5} max={1.5} step={0.05} value={ug} onChange={(e) => setUg(+e.target.value)} />
        </label>
      </div>
      <div className="mt-3 grid grid-cols-2 gap-2 font-mono text-xs sm:grid-cols-4">
        <div>t = {info.t.toFixed(3)}</div>
        <div className="text-amber-300">gas u at wall = {info.uw.toFixed(4)}</div>
        <div>p* = {st.ps.toFixed(4)}</div>
        <div>{st.shock ? `Ms = ${st.Ms.toFixed(2)}` : 'rarefaction'}</div>
      </div>
    </div>
  )
}
