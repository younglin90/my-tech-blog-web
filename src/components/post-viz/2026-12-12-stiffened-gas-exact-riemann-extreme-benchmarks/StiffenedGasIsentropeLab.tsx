'use client'

import { useEffect, useRef, useState } from 'react'

const W = 680
const H = 400
const P0 = 1e5

// isentrope of a stiffened gas: (p + Pinf) / rho^gamma = const
function rhoRatio(p: number, g: number, pinf: number) {
  return Math.pow((p + pinf) / (P0 + pinf), 1 / g)
}
function soundSpeed(p: number, rho: number, g: number, pinf: number) {
  return Math.sqrt((g * (p + pinf)) / rho)
}

export function StiffenedGasIsentropeLab() {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [logDp, setLogDp] = useState(6)
  const [logPinf, setLogPinf] = useState(Math.log10(3.31e8))
  const [gW, setGW] = useState(7.15)
  const [playing, setPlaying] = useState(true)
  const [read, setRead] = useState({ p: P0, ra: 1, rw: 1, ca: 0, cw: 0 })
  const phase = useRef(0)

  const dp = Math.pow(10, logDp)
  const pinf = logPinf <= 0.01 ? 0 : Math.pow(10, logPinf)

  useEffect(() => {
    const cv = canvasRef.current
    if (!cv) return
    const ctx = cv.getContext('2d')
    if (!ctx) return
    let raf = 0
    let frame = 0
    const media = [
      { name: 'air  (γ=1.4, P∞=0)', rho0: 1.2, g: 1.4, pinf: 0, col: '#60a5fa' },
      { name: `water (γ=${gW.toFixed(2)}, P∞=${pinf.toExponential(2)} Pa)`, rho0: 1000, g: gW, pinf, col: '#34d399' },
    ]
    const draw = () => {
      if (playing) phase.current += 0.025
      const s = 0.5 - 0.5 * Math.cos(phase.current) // 0..1 piston stroke
      const p = P0 + s * dp
      ctx.fillStyle = '#0f172a'
      ctx.fillRect(0, 0, W, H)
      ctx.font = '12px monospace'

      // left: two columns squeezed by the same piston pressure
      const x0 = 30, colW = 300, ys = [70, 170]
      const ratios = media.map((m) => rhoRatio(p, m.g, m.pinf))
      media.forEach((m, k) => {
        const y = ys[k]
        const len = colW / ratios[k]
        ctx.strokeStyle = '#475569'
        ctx.strokeRect(x0, y, colW, 50)
        const shade = Math.min(1, 0.25 + 0.25 * Math.log10(ratios[k] * 10))
        ctx.fillStyle = m.col
        ctx.globalAlpha = shade
        ctx.fillRect(x0 + colW - len, y, len, 50)
        ctx.globalAlpha = 1
        ctx.fillStyle = '#e2e8f0'
        ctx.fillRect(x0 + colW - len - 8, y - 6, 8, 62) // piston
        ctx.fillText(m.name, x0, y - 12)
        ctx.fillText(`ρ/ρ0 = ${ratios[k] < 1.001 ? ratios[k].toFixed(6) : ratios[k].toFixed(3)}`, x0 + 4, y + 70)
      })
      ctx.fillStyle = '#fbbf24'
      ctx.fillText(`piston p = ${p.toExponential(3)} Pa`, x0, 290)
      ctx.fillStyle = '#94a3b8'
      ctx.fillText('same piston pressure; length ∝ ρ0/ρ', x0, 310)

      // right: isentropes p(ρ/ρ0) on log axes
      const gx = 380, gy = 40, gw = 280, gh = 300
      const lxMin = 0, lxMax = 3, lyMin = 5, lyMax = 10
      const X = (r: number) => gx + ((Math.log10(r) - lxMin) / (lxMax - lxMin)) * gw
      const Y = (pp: number) => gy + gh - ((Math.log10(pp) - lyMin) / (lyMax - lyMin)) * gh
      ctx.strokeStyle = '#334155'
      ctx.strokeRect(gx, gy, gw, gh)
      ctx.fillStyle = '#94a3b8'
      for (let e = lyMin; e <= lyMax; e++) { ctx.fillText(`1e${e}`, gx - 34, Y(Math.pow(10, e)) + 4) }
      for (let e = lxMin; e <= lxMax; e++) { ctx.fillText(`${Math.pow(10, e)}`, X(Math.pow(10, e)) - (e === lxMax ? 28 : 6), gy + gh + 16) }
      ctx.fillText('ρ/ρ0 (log)', gx + gw - 70, gy + gh + 32)
      ctx.fillText('p [Pa] (log)', gx, gy - 8)
      media.forEach((m, k) => {
        ctx.strokeStyle = m.col
        ctx.lineWidth = 2
        ctx.beginPath()
        for (let i = 0; i <= 200; i++) {
          const pp = Math.pow(10, lyMin + ((lyMax - lyMin) * i) / 200)
          const r = Math.max(1, rhoRatio(pp, m.g, m.pinf))
          const xx = Math.min(X(r), gx + gw)
          if (i === 0) ctx.moveTo(xx, Y(pp)); else ctx.lineTo(xx, Y(pp))
        }
        ctx.stroke()
        ctx.lineWidth = 1
        const r = ratios[k]
        ctx.fillStyle = m.col
        ctx.beginPath()
        ctx.arc(Math.min(X(Math.max(1, r)), gx + gw), Y(p), 5, 0, 2 * Math.PI)
        ctx.fill()
      })
      if (pinf > 0) {
        ctx.strokeStyle = '#f87171'
        ctx.setLineDash([4, 4])
        ctx.beginPath(); ctx.moveTo(gx, Y(pinf)); ctx.lineTo(gx + gw, Y(pinf)); ctx.stroke()
        ctx.setLineDash([])
        ctx.fillStyle = '#f87171'
        ctx.fillText('P∞ (water)', gx + gw - 80, Y(pinf) - 4)
      }

      if (++frame % 12 === 0) {
        setRead({
          p, ra: ratios[0], rw: ratios[1],
          ca: soundSpeed(p, 1.2 * ratios[0], 1.4, 0),
          cw: soundSpeed(p, 1000 * ratios[1], gW, pinf),
        })
      }
      raf = requestAnimationFrame(draw)
    }
    raf = requestAnimationFrame(draw)
    return () => cancelAnimationFrame(raf)
  }, [playing, dp, pinf, gW])

  return (
    <div className="my-6 rounded-lg border border-slate-700 bg-slate-900 p-4 text-slate-200">
      <canvas ref={canvasRef} width={W} height={H} className="w-full max-w-full rounded" />
      <div className="mt-3 grid gap-3 text-sm sm:grid-cols-3">
        <label className="flex flex-col gap-1">piston Δp = {dp.toExponential(1)} Pa
          <input type="range" min={3} max={9.5} step={0.1} value={logDp} onChange={(e) => setLogDp(+e.target.value)} /></label>
        <label className="flex flex-col gap-1">water P∞ = {pinf === 0 ? '0 (ideal gas)' : pinf.toExponential(2) + ' Pa'}
          <input type="range" min={0} max={10} step={0.05} value={logPinf} onChange={(e) => setLogPinf(+e.target.value)} /></label>
        <label className="flex flex-col gap-1">water γ = {gW.toFixed(2)}
          <input type="range" min={1.4} max={8} step={0.05} value={gW} onChange={(e) => setGW(+e.target.value)} /></label>
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-2 text-sm">
        <button className="rounded bg-slate-700 px-3 py-1" onClick={() => setPlaying((v) => !v)}>{playing ? 'Pause' : 'Play'}</button>
        <button className="rounded bg-slate-700 px-3 py-1" onClick={() => { phase.current = 0 }}>Reset</button>
        <span className="ml-auto font-mono text-xs sm:text-sm">
          p {read.p.toExponential(2)} · air c {read.ca.toFixed(0)} m/s · water c {read.cw.toFixed(0)} m/s · Z ratio {((1000 * read.rw * read.cw) / (1.2 * read.ra * read.ca)).toFixed(0)}
        </span>
      </div>
    </div>
  )
}
