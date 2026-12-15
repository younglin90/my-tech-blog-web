'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { ampMatrix, setup, specRad, type Setup } from './PrecondModeDampingLab'

// Browser port of the Python smoothing_factor(): scan a 64x64 Fourier grid row by row,
// take max rho(G) over high-frequency modes (max(|kx|,|ky|) >= pi/2).
const N = 64
const W = 680
const H = 360
const ROWS_PER_STEP = 4

type Scan = { s: Setup; rho: Float32Array; row: number; muHf: number; muAll: number; hist: number[] }

function newScan(s: Setup): Scan {
  return { s, rho: new Float32Array(N * N).fill(NaN), row: 0, muHf: 0, muAll: 0, hist: [] }
}

function scanRow(sc: Scan) {
  if (sc.row >= N) return
  const kx = -Math.PI + (2 * Math.PI * sc.row) / N
  for (let j = 0; j < N; j++) {
    const ky = -Math.PI + (2 * Math.PI * j) / N
    if (sc.row === N / 2 && j === N / 2) continue // kx = ky = 0
    const r = specRad(ampMatrix(sc.s, kx, ky))
    sc.rho[sc.row * N + j] = r
    sc.muAll = Math.max(sc.muAll, r)
    if (Math.max(Math.abs(kx), Math.abs(ky)) >= Math.PI / 2 - 1e-12) sc.muHf = Math.max(sc.muHf, r)
  }
  sc.row++
  sc.hist.push(sc.muHf)
}

const iters = (mu: number) => (mu >= 1 - 1e-12 ? Infinity : Math.log(1e-3) / Math.log(mu))
const fmtN = (n: number) => (Number.isFinite(n) ? n.toFixed(1) : '∞')

function color(r: number) {
  // rho from 0.6 (dark blue, well damped) to 1 (yellow, undamped)
  const t = Math.max(0, Math.min(1, (r - 0.6) / 0.4))
  const R = Math.round(30 + 225 * t)
  const G = Math.round(60 + 170 * t * t)
  const B = Math.round(160 * (1 - t) + 40)
  return `rgb(${R},${G},${B})`
}

export function SmoothingFactorScanRace() {
  const [logM, setLogM] = useState(-2)
  const [ang, setAng] = useState(45)
  const [logEps, setLogEps] = useState(-4) // -4 = off
  const [cfl, setCfl] = useState(0.8)
  const [playing, setPlaying] = useState(false)
  const [info, setInfo] = useState({ row: 0, mu0: 0, mu1: 0, all: 0 })
  const cvs = useRef<HTMLCanvasElement>(null)
  const scans = useRef<Scan[]>([])

  const M = Math.pow(10, logM)
  const epsMin = logEps <= -4 ? 0 : Math.pow(10, logEps)

  const reset = useCallback(() => {
    scans.current = [newScan(setup(M, ang, epsMin, false, cfl)), newScan(setup(M, ang, epsMin, true, cfl))]
  }, [M, ang, epsMin, cfl])
  useEffect(() => { reset() }, [reset])

  const step = useCallback(() => {
    for (let r = 0; r < ROWS_PER_STEP; r++) scans.current.forEach(scanRow)
  }, [])

  const draw = useCallback(() => {
    const ctx = cvs.current?.getContext('2d')
    if (!ctx || scans.current.length < 2) return
    ctx.clearRect(0, 0, W, H)
    ctx.font = '12px sans-serif'
    const cell = 3.4
    const titles = ['ρ(G) map — no preconditioning', 'ρ(G) map — Weiss–Smith']
    scans.current.forEach((sc, k) => {
      const ox = 16 + k * 236, oy = 28
      ctx.fillStyle = '#334155'
      ctx.fillText(titles[k], ox, 18)
      for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
        const r = sc.rho[i * N + j]
        ctx.fillStyle = Number.isNaN(r) ? '#e2e8f0' : color(r)
        ctx.fillRect(ox + i * cell, oy + (N - 1 - j) * cell, cell + 0.5, cell + 0.5)
      }
      // low-frequency box (excluded from mu)
      ctx.strokeStyle = '#ffffff'
      ctx.setLineDash([4, 3])
      ctx.strokeRect(ox + (N / 4) * cell, oy + (N / 4) * cell, (N / 2) * cell, (N / 2) * cell)
      ctx.setLineDash([])
      ctx.fillStyle = '#64748b'
      ctx.fillText('kx →', ox + N * cell - 26, oy + N * cell + 14)
      ctx.fillText('ky ↑', ox - 2, oy + N * cell + 14)
      ctx.fillStyle = k === 0 ? '#dc2626' : '#2563eb'
      ctx.fillText(`μ = ${sc.muHf.toFixed(5)}   n(1e-3) = ${fmtN(iters(sc.muHf))}`, ox, oy + N * cell + 30)
    })
    // colorbar
    for (let i = 0; i < 100; i++) { ctx.fillStyle = color(0.6 + 0.004 * i); ctx.fillRect(16 + i * 2, 300, 2, 10) }
    ctx.fillStyle = '#64748b'
    ctx.fillText('ρ 0.6', 16, 324); ctx.fillText('1.0 (undamped)', 170, 324)
    ctx.fillText('dashed box = low-frequency modes (left to the coarse grid)', 16, 344)
    // history: running mu vs rows scanned
    const px = 490, py = 28, pw = 175, ph = 220
    ctx.strokeStyle = '#94a3b8'
    ctx.strokeRect(px, py, pw, ph)
    ctx.fillStyle = '#334155'
    ctx.fillText('running μ vs kx rows scanned', px, 18)
    const lo = 0.6
    scans.current.forEach((sc, k) => {
      ctx.strokeStyle = k === 0 ? '#dc2626' : '#2563eb'
      ctx.lineWidth = 2
      ctx.beginPath()
      sc.hist.forEach((m, n) => {
        const x = px + ((n + 1) / N) * pw
        const y = py + ph - ((Math.max(m, lo) - lo) / (1 - lo)) * ph
        if (n === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y)
      })
      ctx.stroke()
      ctx.lineWidth = 1
    })
    ctx.fillStyle = '#64748b'
    ctx.fillText('1.0', px - 22, py + 8); ctx.fillText('0.6', px - 22, py + ph)
    ctx.fillText('64', px + pw - 14, py + ph + 14)
  }, [])

  useEffect(() => {
    let raf = 0
    let frame = 0
    const loop = () => {
      if (playing && scans.current[0] && scans.current[0].row < N) step()
      draw()
      if (++frame % 12 === 0 && scans.current.length === 2) {
        const [a, b] = scans.current
        setInfo({ row: a.row, mu0: a.muHf, mu1: b.muHf, all: Math.max(a.muAll, b.muAll) })
      }
      raf = requestAnimationFrame(loop)
    }
    raf = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(raf)
  }, [playing, step, draw])

  const btn = 'px-3 py-1 rounded border border-slate-300 text-sm hover:bg-slate-100 dark:hover:bg-slate-800'
  return (
    <div className="my-6 rounded-lg border border-slate-200 p-4 dark:border-slate-700">
      <canvas ref={cvs} width={W} height={H} className="w-full max-w-full rounded bg-white" style={{ height: 'auto' }} />
      <div className="mt-3 grid gap-2 text-sm sm:grid-cols-2">
        <label>Mach M = {M.toPrecision(2)}
          <input type="range" min={-3} max={-0.3} step={0.1} value={logM} onChange={(e) => setLogM(+e.target.value)} className="w-full" /></label>
        <label>Flow angle to grid = {ang}°
          <input type="range" min={0} max={45} step={1} value={ang} onChange={(e) => setAng(+e.target.value)} className="w-full" /></label>
        <label>Cutoff ε_min = {epsMin === 0 ? 'off' : epsMin.toExponential(0)}
          <input type="range" min={-4} max={-1} step={0.5} value={logEps} onChange={(e) => setLogEps(+e.target.value)} className="w-full" /></label>
        <label>CFL = {cfl.toFixed(2)}
          <input type="range" min={0.3} max={1} step={0.05} value={cfl} onChange={(e) => setCfl(+e.target.value)} className="w-full" /></label>
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <button className={btn} onClick={() => setPlaying((p) => !p)}>{playing ? 'Pause' : 'Play'}</button>
        <button className={btn} onClick={step}>Step</button>
        <button className={btn} onClick={() => { setPlaying(false); reset() }}>Reset</button>
        <span className="text-xs text-slate-500">
          rows {info.row}/64 · μ none {info.mu0.toFixed(5)} ({fmtN(iters(info.mu0))} it) · μ WS {info.mu1.toFixed(4)} ({fmtN(iters(info.mu1))} it) · max ρ all modes {info.all.toFixed(6)}
        </span>
      </div>
    </div>
  )
}

export default SmoothingFactorScanRace
