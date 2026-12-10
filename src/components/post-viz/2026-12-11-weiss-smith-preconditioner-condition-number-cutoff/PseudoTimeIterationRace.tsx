'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { waveSpeeds } from './PreconditionedWaveFrontLab'

const W = 680
const H = 420
const TOL = 1e-6
const COLORS = ['#2563eb', '#16a34a', '#dc2626']

type Case = {
  label: string
  e: Float64Array
  nu: number[]
  it: number
  done: boolean
  hist: { it: number; r: number }[]
}

// same as the Python pseudo_iters: first-order upwind on each characteristic, dτ set by the fastest wave
function makeCase(label: string, speeds: number[], N: number, cfl: number): Case {
  const s = speeds.map(Math.abs)
  const smax = Math.max(...s)
  const nu = s.map((v) => (cfl * v) / smax)
  const e = new Float64Array(3 * N)
  for (let k = 0; k < 3; k++) for (let i = 0; i < N; i++) e[k * N + i] = Math.sin((Math.PI * (i + 0.5)) / N)
  return { label, e, nu, it: 0, done: false, hist: [{ it: 0, r: 1 }] }
}

function maxAbs(e: Float64Array) {
  let m = 0
  for (let i = 0; i < e.length; i++) { const a = Math.abs(e[i]); if (a > m) m = a }
  return m
}

function advance(c: Case, N: number, n: number) {
  // stop test before each sweep, exactly like the Python while-loop
  for (let s = 0; s < n && !c.done; s++) {
    const r = maxAbs(c.e)
    if (r <= TOL) { c.done = true; c.hist.push({ it: c.it, r }); break }
    if (c.it % 50 === 0 && c.it > 0) c.hist.push({ it: c.it, r })
    for (let k = 0; k < 3; k++) {
      const nu = c.nu[k], o = k * N
      for (let i = N - 1; i >= 1; i--) c.e[o + i] -= nu * (c.e[o + i] - c.e[o + i - 1])
      c.e[o] -= nu * c.e[o]
    }
    c.it++
  }
}

export function PseudoTimeIterationRace() {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [logM, setLogM] = useState(-2)
  const [logEps, setLogEps] = useState(-5)
  const [N, setN] = useState(100)
  const [cfl, setCfl] = useState(0.9)
  const [speed, setSpeed] = useState(200)
  const [playing, setPlaying] = useState(false)
  const [resetKey, setResetKey] = useState(0)
  const [read, setRead] = useState({ a: 0, b: 0, ad: false, bd: false, ka: 0, kb: 0 })
  const casesRef = useRef<Case[]>([])
  const stepReq = useRef(0)

  const M = Math.pow(10, logM)
  const eps = Math.pow(10, logEps)

  useEffect(() => {
    casesRef.current = [
      makeCase('no preconditioning', waveSpeeds(M, eps, false), N, cfl),
      makeCase('Weiss–Smith', waveSpeeds(M, eps, true), N, cfl),
    ]
  }, [M, eps, N, cfl, resetKey])

  const draw = useCallback((ctx: CanvasRenderingContext2D) => {
    const cs = casesRef.current
    ctx.fillStyle = '#0f172a'; ctx.fillRect(0, 0, W, H)
    cs.forEach((c, j) => {
      const x0 = 40 + j * 320, w = 280, y0 = 30, h = 170
      ctx.strokeStyle = '#475569'; ctx.strokeRect(x0, y0, w, h)
      ctx.fillStyle = '#e2e8f0'; ctx.font = '12px sans-serif'; ctx.textAlign = 'left'
      ctx.fillText(`${c.label} — iter ${c.it}${c.done ? ' ✓' : ''}`, x0, y0 - 8)
      for (let k = 0; k < 3; k++) {
        ctx.strokeStyle = COLORS[k]; ctx.lineWidth = 1.5; ctx.beginPath()
        for (let i = 0; i < N; i++) {
          const x = x0 + ((i + 0.5) / N) * w
          const y = y0 + h - c.e[k * N + i] * (h - 10)
          if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y)
        }
        ctx.stroke()
      }
      ctx.fillStyle = '#94a3b8'; ctx.font = '11px monospace'
      ctx.fillText(`ν = ${c.nu.map((v) => v.toFixed(3)).join(', ')}`, x0, y0 + h + 14)
    })
    // residual history (log10 max error vs iteration, log x)
    const gx = 60, gy = 240, gw = 590, gh = 150
    ctx.strokeStyle = '#475569'; ctx.strokeRect(gx, gy, gw, gh)
    const itMax = Math.max(1000, ...cs.map((c) => c.it))
    const lx = (it: number) => gx + (Math.log10(Math.max(it, 1)) / Math.log10(itMax)) * gw
    const ly = (r: number) => gy + (-Math.log10(Math.max(r, 1e-7)) / 7) * gh
    ctx.fillStyle = '#94a3b8'; ctx.font = '11px sans-serif'; ctx.textAlign = 'right'
    for (let p = 0; p <= 6; p += 2) ctx.fillText(`1e-${p}`, gx - 4, ly(Math.pow(10, -p)) + 4)
    ctx.textAlign = 'center'
    ctx.fillText(`pseudo-time iteration (log, max ${itMax})`, gx + gw / 2, gy + gh + 16)
    ctx.strokeStyle = '#64748b'; ctx.setLineDash([4, 4]); ctx.beginPath()
    ctx.moveTo(gx, ly(TOL)); ctx.lineTo(gx + gw, ly(TOL)); ctx.stroke(); ctx.setLineDash([])
    ;['#f97316', '#22d3ee'].forEach((col, j) => {
      const c = cs[j]; if (!c) return
      ctx.strokeStyle = col; ctx.lineWidth = 2; ctx.beginPath()
      c.hist.forEach((p, i) => { const x = lx(p.it), y = ly(p.r); if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y) })
      ctx.stroke()
      ctx.fillStyle = col; ctx.textAlign = 'left'
      ctx.fillText(c.label, gx + 8, gy + 14 + j * 14)
    })
  }, [N])

  useEffect(() => {
    const cv = canvasRef.current
    if (!cv) return
    const ctx = cv.getContext('2d')
    if (!ctx) return
    let raf = 0, frame = 0
    const loop = () => {
      const cs = casesRef.current
      if (playing || stepReq.current > 0) {
        const n = playing ? speed : 1
        cs.forEach((c) => advance(c, N, n))
        stepReq.current = 0
      }
      draw(ctx)
      frame++
      if (frame % 12 === 0 && cs.length === 2) {
        setRead({ a: cs[0].it, b: cs[1].it, ad: cs[0].done, bd: cs[1].done,
          ka: Math.max(...cs[0].nu) / Math.min(...cs[0].nu), kb: Math.max(...cs[1].nu) / Math.min(...cs[1].nu) })
      }
      if (cs.length === 2 && cs[0].done && cs[1].done && playing) setPlaying(false)
      raf = requestAnimationFrame(loop)
    }
    raf = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(raf)
  }, [playing, speed, N, draw])

  return (
    <div className="my-6 rounded-lg border border-slate-700 bg-slate-900 p-4 text-slate-200">
      <canvas ref={canvasRef} width={W} height={H} className="w-full max-w-full rounded" />
      <div className="mt-3 grid gap-3 text-sm sm:grid-cols-2">
        <label className="flex flex-col gap-1">M = {M.toExponential(1)}
          <input type="range" min={-3} max={-0.3} step={0.05} value={logM} onChange={(e) => setLogM(+e.target.value)} /></label>
        <label className="flex flex-col gap-1">cutoff ε = {eps.toExponential(0)}
          <input type="range" min={-5} max={-1} step={0.25} value={logEps} onChange={(e) => setLogEps(+e.target.value)} /></label>
        <label className="flex flex-col gap-1">cells N = {N}
          <input type="range" min={20} max={100} step={10} value={N} onChange={(e) => setN(+e.target.value)} /></label>
        <label className="flex flex-col gap-1">CFL = {cfl.toFixed(2)}
          <input type="range" min={0.3} max={1} step={0.05} value={cfl} onChange={(e) => setCfl(+e.target.value)} /></label>
        <label className="flex flex-col gap-1">iterations per frame = {speed}
          <input type="range" min={10} max={5000} step={10} value={speed} onChange={(e) => setSpeed(+e.target.value)} /></label>
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-2 text-sm">
        <button className="rounded bg-slate-700 px-3 py-1" onClick={() => setPlaying((p) => !p)}>{playing ? 'Pause' : 'Play'}</button>
        <button className="rounded bg-slate-700 px-3 py-1" onClick={() => { stepReq.current = 1 }}>Step</button>
        <button className="rounded bg-slate-700 px-3 py-1" onClick={() => { setPlaying(false); setResetKey((k) => k + 1) }}>Reset</button>
        <span className="ml-auto font-mono text-xs sm:text-sm">
          no PC: {read.a}{read.ad ? ' ✓' : ''} (κ {read.ka.toFixed(1)}) · WS: {read.b}{read.bd ? ' ✓' : ''} (κ {read.kb.toFixed(2)}) · tol 1e-6
        </span>
      </div>
    </div>
  )
}
