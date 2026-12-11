'use client'

import { useCallback, useEffect, useRef, useState } from 'react'

const W = 680
const H = 430
const TOL = 1e-12

// state: rho [kg/m3], u [m/s], p [Pa], g (gamma), pinf [Pa]
type S = { rho: number; u: number; p: number; g: number; pinf: number }

const PRESETS: Record<string, { L: S; R: S }> = {
  'epoxy-spinel': { L: { rho: 1840, u: 0, p: 2.5e9, g: 2.43, pinf: 5.3e9 }, R: { rho: 3622, u: 0, p: 1e5, g: 2.94, pinf: 12.08e9 } },
  'air-water': { L: { rho: 1, u: 0, p: 1e9, g: 1.4, pinf: 0 }, R: { rho: 1000, u: 0, p: 1e5, g: 7.15, pinf: 3.31e8 } },
  'water 1% dp': { L: { rho: 1000, u: 0, p: 1.01e5, g: 7.15, pinf: 3.31e8 }, R: { rho: 1000, u: 0, p: 1e5, g: 7.15, pinf: 3.31e8 } },
}

// same as sg_side_f in the Python code: Toro's f_K with p shifted by Pinf
function sideF(ps: number, s: S): [number, number] {
  const pb = s.p + s.pinf, sb = ps + s.pinf, g = s.g
  const c = Math.sqrt((g * pb) / s.rho)
  if (sb > pb) {
    const A = 2 / ((g + 1) * s.rho), B = ((g - 1) / (g + 1)) * pb
    const q = Math.sqrt(A / (sb + B))
    return [(sb - pb) * q, q * (1 - (0.5 * (sb - pb)) / (sb + B))]
  }
  const r = sb / pb
  return [((2 * c) / (g - 1)) * (Math.pow(r, (g - 1) / (2 * g)) - 1), Math.pow(r, -(g + 1) / (2 * g)) / (s.rho * c)]
}

function initialGuess(L: S, R: S) {
  const zL = Math.sqrt(L.g * (L.p + L.pinf) * L.rho), zR = Math.sqrt(R.g * (R.p + R.pinf) * R.rho)
  const ps = (zR * L.p + zL * R.p + zL * zR * (L.u - R.u)) / (zL + zR)
  return Math.max(ps, floorP(L, R))
}
function floorP(L: S, R: S) {
  return -Math.min(L.pinf, R.pinf) + 1e-6 * Math.max(L.p + L.pinf, R.p + R.pinf)
}
function starU(ps: number, L: S, R: S) {
  return 0.5 * (L.u + R.u) + 0.5 * (sideF(ps, R)[0] - sideF(ps, L)[0])
}

// exact solution at x/t, Toro's sampling with p -> p + Pinf
function sample(xi: number, ps: number, us: number, L: S, R: S): [number, number] {
  const left = xi <= us
  const s = left ? L : R
  const sg = left ? -1 : 1
  const g = s.g, pb = s.p + s.pinf, sb = ps + s.pinf
  const c = Math.sqrt((g * pb) / s.rho)
  const m = (g - 1) / (g + 1)
  if (sb > pb) {
    const Ssh = s.u + sg * c * Math.sqrt(((g + 1) / (2 * g)) * (sb / pb) + (g - 1) / (2 * g))
    if (sg * (xi - Ssh) >= 0) return [s.rho, s.p]
    return [s.rho * ((sb / pb + m) / (m * (sb / pb) + 1)), ps]
  }
  const rhoS = s.rho * Math.pow(sb / pb, 1 / g)
  const cS = Math.sqrt((g * sb) / rhoS)
  const head = s.u + sg * c, tail = us + sg * cS
  if (sg * (xi - head) >= 0) return [s.rho, s.p]
  if (sg * (xi - tail) <= 0) return [rhoS, ps]
  const k = 2 / (g + 1) - sg * (m / c) * (s.u - xi)
  const rho = s.rho * Math.pow(k, 2 / (g - 1))
  return [rho, pb * Math.pow(k, (2 * g) / (g - 1)) - s.pinf]
}

export function StiffenedRiemannNewtonRace() {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [preset, setPreset] = useState('epoxy-spinel')
  const [logPL, setLogPL] = useState(Math.log10(2.5e9))
  const [rhoL, setRhoL] = useState(1840)
  const [logPinfR, setLogPinfR] = useState(Math.log10(12.08e9))
  const [playing, setPlaying] = useState(false)
  const [resetKey, setResetKey] = useState(0)
  const [read, setRead] = useState({ it: 0, ps: 0, us: 0, done: false, mach: 0, lin: 0, rl: 0, rr: 0, t: 0 })
  const stepReq = useRef(0)

  const base = PRESETS[preset]
  const L: S = { ...base.L, p: Math.pow(10, logPL), rho: rhoL }
  const R: S = { ...base.R, pinf: logPinfR <= 0.01 ? 0 : Math.pow(10, logPinfR) }
  const key = JSON.stringify([L, R])

  const choose = (name: string) => {
    const P = PRESETS[name]
    setPreset(name)
    setLogPL(Math.log10(P.L.p))
    setRhoL(P.L.rho)
    setLogPinfR(P.R.pinf > 0 ? Math.log10(P.R.pinf) : 0)
    setPlaying(false)
  }

  const run = useCallback(() => {
    const Ls: S = JSON.parse(key)[0], Rs: S = JSON.parse(key)[1]
    return { L: Ls, R: Rs, ps: initialGuess(Ls, Rs), it: 0, hist: [] as number[], done: false, t: 0 }
  }, [key])
  const st = useRef(run())

  useEffect(() => { st.current = run() }, [run, resetKey])

  useEffect(() => {
    const cv = canvasRef.current
    if (!cv) return
    const ctx = cv.getContext('2d')
    if (!ctx) return
    let raf = 0, frame = 0
    const newton = () => {
      const s = st.current
      if (s.done) return
      const [fL, dL] = sideF(s.ps, s.L), [fR, dR] = sideF(s.ps, s.R)
      const nw = Math.max(s.ps - (fL + fR + s.R.u - s.L.u) / (dL + dR), floorP(s.L, s.R))
      const ch = Math.abs(nw - s.ps) / Math.abs(0.5 * (nw + s.ps))
      s.ps = nw; s.it++; s.hist.push(ch)
      if (ch < TOL || s.it >= 50) s.done = true
    }
    const draw = () => {
      const s = st.current
      if (stepReq.current > 0) { stepReq.current = 0; if (!s.done) newton(); else s.t = Math.min(1, s.t + 0.05) }
      if (playing) {
        if (!s.done) { if (frame % 20 === 0) newton() } else s.t = Math.min(1, s.t + 0.004)
      }
      const us = starU(s.ps, s.L, s.R)
      const cL = Math.sqrt((s.L.g * (s.L.p + s.L.pinf)) / s.L.rho), cR = Math.sqrt((s.R.g * (s.R.p + s.R.pinf)) / s.R.rho)
      const smax = Math.max(cL + Math.abs(s.L.u), cR + Math.abs(s.R.u), Math.abs(us)) * 1.6
      const tEnd = 0.48 / smax // domain x in [-0.5, 0.5] m
      const t = s.t * tEnd

      ctx.fillStyle = '#0f172a'
      ctx.fillRect(0, 0, W, H)
      ctx.font = '12px monospace'
      // profiles (left panel)
      const gx = 50, gw = 380, panels = [{ y: 30, h: 160, name: 'p [Pa] (log)', i: 1 }, { y: 230, h: 160, name: 'ρ [kg/m³]', i: 0 }]
      const N = 380
      const vals: [number, number][] = []
      for (let i = 0; i < N; i++) {
        const x = -0.5 + (i + 0.5) / N
        vals.push(t > 0 ? sample(x / t, s.ps, us, s.L, s.R) : (x < 0 ? [s.L.rho, s.L.p] : [s.R.rho, s.R.p]))
      }
      panels.forEach((pn) => {
        const isP = pn.i === 1
        const tr = (v: number) => (isP ? Math.log10(Math.max(v, 1)) : v)
        let lo = Infinity, hi = -Infinity
        for (const v of vals) { const y = tr(v[pn.i]); lo = Math.min(lo, y); hi = Math.max(hi, y) }
        const pad = (hi - lo) * 0.1 + (isP ? 0.2 : 1e-3 * Math.abs(hi) + 1e-9)
        lo -= pad; hi += pad
        ctx.strokeStyle = '#334155'; ctx.strokeRect(gx, pn.y, gw, pn.h)
        ctx.fillStyle = '#94a3b8'
        ctx.fillText(pn.name, gx, pn.y - 6)
        ctx.fillText(isP ? `1e${hi.toFixed(1)}` : hi.toPrecision(5), gx + gw + 4, pn.y + 10)
        ctx.fillText(isP ? `1e${lo.toFixed(1)}` : lo.toPrecision(5), gx + gw + 4, pn.y + pn.h)
        ctx.strokeStyle = isP ? '#fbbf24' : '#34d399'; ctx.lineWidth = 2
        ctx.beginPath()
        vals.forEach((v, i) => {
          const xx = gx + (i / (N - 1)) * gw, yy = pn.y + pn.h - ((tr(v[pn.i]) - lo) / (hi - lo)) * pn.h
          if (i === 0) ctx.moveTo(xx, yy); else ctx.lineTo(xx, yy)
        })
        ctx.stroke(); ctx.lineWidth = 1
      })
      ctx.fillStyle = '#94a3b8'
      ctx.fillText(`x ∈ [-0.5, 0.5] m   t = ${t.toExponential(2)} s`, gx, H - 14)
      if (!s.done) { ctx.fillStyle = '#f87171'; ctx.fillText('Newton not converged — profile uses current p* iterate', gx + 4, 50) }

      // Newton history (right panel)
      const hx = 540, hy = 30, hw = 125, hh = 360
      ctx.strokeStyle = '#334155'; ctx.strokeRect(hx, hy, hw, hh)
      ctx.fillStyle = '#94a3b8'
      ctx.fillText('|Δp*|/p* per Newton', hx - 40, hy - 12)
      const Yh = (v: number) => hy + ((0 - Math.log10(Math.max(v, 1e-17))) / 17) * hh
      for (const e of [0, -4, -8, -12, -16]) ctx.fillText(`1e${e}`, hx - 40, Yh(Math.pow(10, e)) + 4)
      ctx.strokeStyle = '#f87171'; ctx.setLineDash([3, 3])
      ctx.beginPath(); ctx.moveTo(hx, Yh(TOL)); ctx.lineTo(hx + hw, Yh(TOL)); ctx.stroke(); ctx.setLineDash([])
      ctx.fillStyle = '#60a5fa'
      s.hist.forEach((v, i) => {
        const xx = hx + 12 + i * 18, yy = Yh(v)
        ctx.fillRect(xx - 4, yy - 4, 8, 8)
        ctx.fillText(`${i + 1}`, xx - 3, hy + hh + 14)
      })

      if (++frame % 12 === 0) {
        const zL = Math.sqrt(s.L.g * (s.L.p + s.L.pinf) * s.L.rho), zR = Math.sqrt(s.R.g * (s.R.p + s.R.pinf) * s.R.rho)
        const m = (sd: S) => { const pb = sd.p + sd.pinf, sb = s.ps + sd.pinf, k = (sd.g - 1) / (sd.g + 1); return sb > pb ? sd.rho * (sb / pb + k) / (k * sb / pb + 1) : sd.rho * Math.pow(sb / pb, 1 / sd.g) }
        setRead({ it: s.it, ps: s.ps, us, done: s.done, mach: us / cR, lin: (s.L.p - s.R.p) / (zL + zR), rl: m(s.L), rr: m(s.R), t: s.t })
      }
      raf = requestAnimationFrame(draw)
    }
    raf = requestAnimationFrame(draw)
    return () => cancelAnimationFrame(raf)
  }, [playing, key, resetKey])

  return (
    <div className="my-6 rounded-lg border border-slate-700 bg-slate-900 p-4 text-slate-200">
      <div className="mb-2 flex flex-wrap gap-2 text-sm">
        {Object.keys(PRESETS).map((n) => (
          <button key={n} className={`rounded px-3 py-1 ${n === preset ? 'bg-sky-700' : 'bg-slate-700'}`} onClick={() => choose(n)}>{n}</button>
        ))}
      </div>
      <canvas ref={canvasRef} width={W} height={H} className="w-full max-w-full rounded" />
      <div className="mt-3 grid gap-3 text-sm sm:grid-cols-3">
        <label className="flex flex-col gap-1">left p = {Math.pow(10, logPL).toExponential(3)} Pa
          <input type="range" min={5} max={10} step={0.001} value={logPL} onChange={(e) => setLogPL(+e.target.value)} /></label>
        <label className="flex flex-col gap-1">left ρ = {rhoL.toFixed(0)} kg/m³
          <input type="range" min={1} max={4000} step={1} value={rhoL} onChange={(e) => setRhoL(+e.target.value)} /></label>
        <label className="flex flex-col gap-1">right P∞ = {logPinfR <= 0.01 ? '0' : Math.pow(10, logPinfR).toExponential(2)} Pa
          <input type="range" min={0} max={10.5} step={0.01} value={logPinfR} onChange={(e) => setLogPinfR(+e.target.value)} /></label>
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-2 text-sm">
        <button className="rounded bg-slate-700 px-3 py-1" onClick={() => setPlaying((v) => !v)}>{playing ? 'Pause' : 'Play'}</button>
        <button className="rounded bg-slate-700 px-3 py-1" onClick={() => { stepReq.current = 1 }}>Step</button>
        <button className="rounded bg-slate-700 px-3 py-1" onClick={() => { setPlaying(false); setResetKey((k) => k + 1) }}>Reset</button>
      </div>
      <div className="mt-2 font-mono text-xs sm:text-sm">
        iters {read.it}{read.done ? ' ✓' : ''} · p* {read.ps.toExponential(4)} Pa · u* {read.us.toExponential(4)} m/s · ρL* {read.rl.toFixed(2)} · ρR* {read.rr.toFixed(2)}
        <br />u*/c_R {read.mach.toExponential(2)} · acoustic estimate Δp/(Z_L+Z_R) {read.lin.toExponential(3)} m/s
      </div>
    </div>
  )
}
