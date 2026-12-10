'use client'

import { useEffect, useRef, useState } from 'react'

const W = 680
const H = 360

// wave speeds of the 1D Euler system, normalised by the sound speed c
export function waveSpeeds(M: number, eps: number, precond: boolean): number[] {
  if (!precond) return [M - 1, M, M + 1]
  const Ur = Math.min(1, Math.max(M, eps))
  const a = 0.5 * (1 - Ur * Ur)
  const up = M * (1 - a)
  const cp = Math.sqrt(a * a * M * M + Ur * Ur)
  return [up - cp, M, up + cp]
}

export function kappaOf(s: number[]): number {
  const m = s.map(Math.abs)
  return Math.max(...m) / Math.min(...m)
}

const COLORS = ['#2563eb', '#16a34a', '#dc2626']
const NAMES = ["u'-c'", 'u', "u'+c'"]

export function PreconditionedWaveFrontLab() {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [logM, setLogM] = useState(-2)
  const [logEps, setLogEps] = useState(-5)
  const [precond, setPrecond] = useState(true)
  const [playing, setPlaying] = useState(true)
  const [resetKey, setResetKey] = useState(0)
  const [readout, setReadout] = useState({ tau: 0, kappa: 0 })
  const tauRef = useRef(0)

  const M = Math.pow(10, logM)
  const eps = Math.pow(10, logEps)

  useEffect(() => {
    tauRef.current = 0
  }, [resetKey, logM, logEps, precond])

  useEffect(() => {
    const cv = canvasRef.current
    if (!cv) return
    const ctx = cv.getContext('2d')
    if (!ctx) return
    let raf = 0
    let frame = 0
    const s = waveSpeeds(M, eps, precond)
    const smax = Math.max(...s.map(Math.abs))
    const kap = kappaOf(s)
    // pseudo-time scaled so the fastest wave reaches the edge in ~4 s
    const draw = () => {
      if (playing) tauRef.current += 1 / 240
      const tau = tauRef.current
      ctx.clearRect(0, 0, W, H)
      ctx.fillStyle = '#0f172a'
      ctx.fillRect(0, 0, W, H)
      const cx = W / 2
      const half = W / 2 - 40
      // axis
      ctx.strokeStyle = '#475569'
      ctx.beginPath(); ctx.moveTo(40, 200); ctx.lineTo(W - 40, 200); ctx.stroke()
      ctx.fillStyle = '#94a3b8'; ctx.font = '12px sans-serif'; ctx.textAlign = 'center'
      ctx.fillText('x (fastest wave reaches the edge at τ = 1)', cx, 345)
      ctx.fillText('initial disturbance', cx, 225)
      // initial pulse location
      ctx.fillStyle = '#e2e8f0'
      ctx.beginPath(); ctx.arc(cx, 200, 4, 0, Math.PI * 2); ctx.fill()
      // wave fronts
      s.forEach((v, k) => {
        const pos = cx + (v / smax) * half * Math.min(tau, 1.2)
        const y = 80 + k * 40
        ctx.strokeStyle = COLORS[k]; ctx.lineWidth = 2
        ctx.beginPath(); ctx.moveTo(cx, y); ctx.lineTo(pos, y); ctx.stroke()
        ctx.fillStyle = COLORS[k]
        ctx.beginPath(); ctx.arc(pos, y, 6, 0, Math.PI * 2); ctx.fill()
        ctx.textAlign = 'left'; ctx.font = '12px monospace'
        ctx.fillText(`${NAMES[k]} = ${v.toFixed(4)} c`, 50, y - 8)
        // pulse on main axis
        ctx.globalAlpha = 0.6
        ctx.beginPath(); ctx.arc(pos, 200, 9, 0, Math.PI * 2); ctx.fill()
        ctx.globalAlpha = 1
      })
      // bar of relative speeds
      ctx.textAlign = 'left'; ctx.fillStyle = '#e2e8f0'; ctx.font = '13px sans-serif'
      ctx.fillText(`κ = |λ|max / |λ|min = ${kap.toFixed(2)}`, 50, 260)
      const slowFrac = Math.min(...s.map(Math.abs)) / smax
      ctx.fillStyle = '#334155'; ctx.fillRect(50, 275, 580, 14)
      ctx.fillStyle = slowFrac < 0.1 ? '#f97316' : '#22c55e'
      ctx.fillRect(50, 275, 580 * slowFrac, 14)
      ctx.fillStyle = '#cbd5e1'; ctx.font = '11px sans-serif'
      ctx.fillText('slowest wave distance when the fastest one exits (1 = all equal)', 50, 305)
      ctx.fillText(precond ? 'Weiss–Smith preconditioning ON' : 'no preconditioning', 50, 325)
      if (tau > 1.6) tauRef.current = 0
      frame++
      if (frame % 12 === 0) setReadout({ tau, kappa: kap })
      raf = requestAnimationFrame(draw)
    }
    raf = requestAnimationFrame(draw)
    return () => cancelAnimationFrame(raf)
  }, [M, eps, precond, playing])

  return (
    <div className="my-6 rounded-lg border border-slate-700 bg-slate-900 p-4 text-slate-200">
      <canvas ref={canvasRef} width={W} height={H} className="w-full max-w-full rounded" />
      <div className="mt-3 grid gap-3 text-sm sm:grid-cols-2">
        <label className="flex flex-col gap-1">
          Mach number M = {M.toExponential(1)}
          <input type="range" min={-4} max={-0.1} step={0.05} value={logM} onChange={(e) => setLogM(+e.target.value)} />
        </label>
        <label className="flex flex-col gap-1">
          cutoff ε = {eps.toExponential(0)} (U_r = min(c, max(|u|, εc)))
          <input type="range" min={-5} max={-0.5} step={0.25} value={logEps} onChange={(e) => setLogEps(+e.target.value)} disabled={!precond} />
        </label>
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-2 text-sm">
        <button className="rounded bg-slate-700 px-3 py-1" onClick={() => setPlaying((p) => !p)}>{playing ? 'Pause' : 'Play'}</button>
        <button className="rounded bg-slate-700 px-3 py-1" onClick={() => setResetKey((k) => k + 1)}>Reset</button>
        <label className="ml-2 flex items-center gap-1">
          <input type="checkbox" checked={precond} onChange={(e) => setPrecond(e.target.checked)} /> preconditioning
        </label>
        <span className="ml-auto font-mono">τ = {readout.tau.toFixed(2)} · κ = {readout.kappa.toFixed(2)}</span>
      </div>
    </div>
  )
}
