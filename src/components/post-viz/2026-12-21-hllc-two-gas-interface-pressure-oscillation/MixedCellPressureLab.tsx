'use client'
import { useEffect, useRef, useState } from 'react'

const W = 720
const H = 420
const NC = 40

// Frozen-velocity upwind advection (u = 1) of a two-gas slab.
// Both rows carry rho and rho*e = p*phi exactly; they differ only in how phi = 1/(gamma-1) is mixed:
//   conservative: transport rho*phi, then phi = (rho*phi)/rho  (mass-weighted)
//   quasi-conservative: transport phi itself (volume-weighted, like rho*e)
// Pressure is then diagnosed from the EOS: p = rho*e / phi. It should stay 1.
type State = { rho: Float64Array; rhoe: Float64Array; rphi: Float64Array; phi: Float64Array; step: number }

export function MixedCellPressureLab() {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [ratio, setRatio] = useState(10)
  const [g2, setG2] = useState(1.67)
  const [nu, setNu] = useState(0.25)
  const [playing, setPlaying] = useState(false)
  const [read, setRead] = useState({ step: 0, pc: 1, pq: 1 })
  const sim = useRef<State>(null as never)
  const par = useRef({ ratio, g2, nu })
  par.current = { ratio, g2, nu }

  const reset = () => {
    const { ratio: r, g2: g } = par.current
    const rho = new Float64Array(NC), rhoe = new Float64Array(NC), rphi = new Float64Array(NC), phi = new Float64Array(NC)
    for (let i = 0; i < NC; i++) {
      const inside = i >= 12 && i < 24
      const ph = inside ? 1 / (g - 1) : 1 / 0.4
      rho[i] = inside ? r : 1
      phi[i] = ph
      rhoe[i] = ph // p = 1
      rphi[i] = rho[i] * ph
    }
    sim.current = { rho, rhoe, rphi, phi, step: 0 }
  }
  if (!sim.current) reset()

  const stepOnce = () => {
    const s = sim.current
    const v = par.current.nu
    const up = (a: Float64Array) => {
      const b = Float64Array.from(a)
      for (let i = 0; i < NC; i++) b[i] = (1 - v) * a[i] + v * a[(i - 1 + NC) % NC]
      a.set(b)
    }
    up(s.rho); up(s.rhoe); up(s.rphi); up(s.phi)
    s.step++
  }

  const pressures = () => {
    const s = sim.current
    const pc = new Float64Array(NC), pq = new Float64Array(NC)
    for (let i = 0; i < NC; i++) {
      pc[i] = s.rhoe[i] / (s.rphi[i] / s.rho[i])
      pq[i] = s.rhoe[i] / s.phi[i]
    }
    return { pc, pq }
  }

  const draw = () => {
    const c = canvasRef.current
    if (!c) return
    const ctx = c.getContext('2d')!
    const s = sim.current
    const { pc, pq } = pressures()
    ctx.fillStyle = '#0f172a'; ctx.fillRect(0, 0, W, H)
    const x0 = 60, x1 = W - 20, cw = (x1 - x0) / NC
    const gA = 1.4, gB = par.current.g2
    // top strip: gas fraction from quasi phi
    ctx.fillStyle = '#cbd5e1'; ctx.font = '12px sans-serif'
    ctx.fillText('gas map (gamma from transported phi)', x0, 18)
    for (let i = 0; i < NC; i++) {
      const g = 1 + 1 / s.phi[i]
      const f = Math.min(1, Math.max(0, (g - gA) / (gB - gA || 1)))
      ctx.fillStyle = `rgb(${Math.round(56 + f * 188)},${Math.round(189 - f * 75)},${Math.round(248 - f * 166)})`
      ctx.fillRect(x0 + i * cw, 26, cw - 1, 26)
    }
    // pressure panel
    const py0 = 90, py1 = H - 40
    let lo = 1, hi = 1
    for (let i = 0; i < NC; i++) { lo = Math.min(lo, pc[i], pq[i]); hi = Math.max(hi, pc[i], pq[i]) }
    const pad = Math.max(0.05, (hi - lo) * 0.15)
    lo -= pad; hi += pad
    const Y = (p: number) => py1 - ((p - lo) / (hi - lo)) * (py1 - py0)
    ctx.strokeStyle = '#334155'; ctx.lineWidth = 1
    ctx.strokeRect(x0, py0, x1 - x0, py1 - py0)
    ctx.fillStyle = '#94a3b8'
    for (let k = 0; k <= 4; k++) {
      const p = lo + ((hi - lo) * k) / 4
      ctx.fillText(p.toFixed(3), 8, Y(p) + 4)
    }
    ctx.setLineDash([4, 4]); ctx.strokeStyle = '#64748b'
    ctx.beginPath(); ctx.moveTo(x0, Y(1)); ctx.lineTo(x1, Y(1)); ctx.stroke(); ctx.setLineDash([])
    const line = (p: Float64Array, col: string) => {
      ctx.strokeStyle = col; ctx.lineWidth = 2; ctx.beginPath()
      for (let i = 0; i < NC; i++) {
        const X = x0 + (i + 0.5) * cw
        if (i === 0) ctx.moveTo(X, Y(p[i])); else ctx.lineTo(X, Y(p[i]))
      }
      ctx.stroke()
      ctx.fillStyle = col
      for (let i = 0; i < NC; i++) { ctx.beginPath(); ctx.arc(x0 + (i + 0.5) * cw, Y(p[i]), 2.5, 0, 7); ctx.fill() }
    }
    line(pc, '#f472b6'); line(pq, '#38bdf8')
    ctx.fillStyle = '#f472b6'; ctx.fillText('p from mass-weighted phi (transport rho*phi)', x0 + 8, py0 + 16)
    ctx.fillStyle = '#38bdf8'; ctx.fillText('p from volume-weighted phi (transport phi)', x0 + 8, py0 + 32)
    ctx.fillStyle = '#cbd5e1'; ctx.fillText('diagnosed pressure p = rho*e / phi   (exact answer: 1)', x0, py0 - 8)
    ctx.fillText(`cell index (periodic, u = 1, Courant ${par.current.nu.toFixed(2)})`, x0, H - 14)
  }

  const snapshot = () => {
    const { pc, pq } = pressures()
    let mc = 0, mq = 0
    for (let i = 0; i < NC; i++) { mc = Math.max(mc, Math.abs(pc[i] - 1)); mq = Math.max(mq, Math.abs(pq[i] - 1)) }
    setRead({ step: sim.current.step, pc: mc, pq: mq })
  }

  useEffect(() => { reset(); draw(); snapshot() }, [ratio, g2]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { draw() }, [nu]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!playing) return
    let raf = 0, frame = 0
    const loop = () => {
      frame++
      if (frame % 6 === 0) { stepOnce(); draw() }
      if (frame % 12 === 0) snapshot()
      raf = requestAnimationFrame(loop)
    }
    raf = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(raf)
  }, [playing]) // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="my-6 rounded-lg border border-slate-700 bg-slate-900 p-3 text-sm text-slate-200">
      <canvas ref={canvasRef} width={W} height={H} className="w-full rounded" />
      <div className="mt-3 grid gap-2 sm:grid-cols-3">
        <label className="flex items-center gap-2">rho ratio
          <input type="range" min={1} max={100} step={1} value={ratio} onChange={(e) => { setPlaying(false); setRatio(+e.target.value) }} className="flex-1" />
          <span className="w-10 font-mono">{ratio}</span></label>
        <label className="flex items-center gap-2">gamma2
          <input type="range" min={1.4} max={4.4} step={0.01} value={g2} onChange={(e) => { setPlaying(false); setG2(+e.target.value) }} className="flex-1" />
          <span className="w-10 font-mono">{g2.toFixed(2)}</span></label>
        <label className="flex items-center gap-2">Courant
          <input type="range" min={0.05} max={1} step={0.05} value={nu} onChange={(e) => setNu(+e.target.value)} className="flex-1" />
          <span className="w-10 font-mono">{nu.toFixed(2)}</span></label>
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        <button onClick={() => setPlaying((v) => !v)} className="rounded bg-sky-600 px-3 py-1">{playing ? 'Pause' : 'Play'}</button>
        <button onClick={() => { setPlaying(false); stepOnce(); draw(); snapshot() }} className="rounded bg-slate-700 px-3 py-1">Step</button>
        <button onClick={() => { setPlaying(false); reset(); draw(); snapshot() }} className="rounded bg-slate-700 px-3 py-1">Reset</button>
      </div>
      <div className="mt-3 grid gap-x-4 font-mono text-xs sm:grid-cols-3">
        <span>step {read.step}</span>
        <span style={{ color: '#f472b6' }}>max|p-1| rho*phi: {read.pc.toExponential(2)}</span>
        <span style={{ color: '#38bdf8' }}>max|p-1| phi: {read.pq.toExponential(2)}</span>
      </div>
    </div>
  )
}
