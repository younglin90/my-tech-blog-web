'use client'

import { useEffect, useRef, useState } from 'react'

const W = 680
const H = 420
const GAM = [1.4, 2.35]
const PINF = [0, 1e9]
const CV = [718, 2472]
const P0 = 1e5
const T0 = 300

const vol = (k: number, p: number, T: number) => ((GAM[k] - 1) * CV[k] * T) / (p + PINF[k])
const en = (k: number, p: number, T: number) => CV[k] * T + PINF[k] * vol(k, p, T)

// eq.(25) Newton: sum Y nu_k(p,T) = nu, sum Y e_k(p,T) = e
function ptEquilibrium(Y: number[], nu: number, e: number, p: number, T: number) {
  for (let it = 0; it < 50; it++) {
    let r1 = -nu, r2 = -e, j11 = 0, j12 = 0, j21 = 0, j22 = 0
    for (let k = 0; k < 2; k++) {
      const v = vol(k, p, T), dvp = -v / (p + PINF[k]), dvT = v / T
      r1 += Y[k] * v; r2 += Y[k] * en(k, p, T)
      j11 += Y[k] * dvp; j12 += Y[k] * dvT
      j21 += Y[k] * PINF[k] * dvp; j22 += Y[k] * (CV[k] + PINF[k] * dvT)
    }
    const det = j11 * j22 - j12 * j21
    const dp = (-r1 * j22 + r2 * j12) / det
    const dT = (-r2 * j11 + r1 * j21) / det
    p = Math.max(p + dp, 0.2 * p); T = Math.max(T + dT, 0.5 * T)
    if (Math.abs(dp) < 1e-9 * p && Math.abs(dT) < 1e-12 * T) break
  }
  return [p, T]
}

function compact(a: number[], p: number, T: number) {
  const nuk = [vol(0, p, T), vol(1, p, T)]
  const rho = a[0] / nuk[0] + a[1] / nuk[1]
  const Y = [a[0] / nuk[0] / rho, a[1] / nuk[1] / rho]
  const kTk = [1 / (p + PINF[0]), 1 / (p + PINF[1])]
  const kT = a[0] * kTk[0] + a[1] * kTk[1], b = 1 / T, nu = 1 / rho
  const Cp = Y[0] * GAM[0] * CV[0] + Y[1] * GAM[1] * CV[1]
  const den = kT * Cp - T * nu * b * b
  const lam = kTk.map((v) => (v * Cp - T * nu * b * b) / den)
  const cPT = Math.sqrt(1 / (rho * (kT - (T * b * b) / (rho * Cp))))
  const sInv = a[0] / (GAM[0] * (p + PINF[0])) + a[1] / (GAM[1] * (p + PINF[1]))
  const cW = Math.sqrt(1 / (rho * sInv))
  return { rho, Y, lam, cPT, cW, nuk }
}

type Cfg = { logA: number; strain: number; n: number }
type Sim = {
  Y: number[]; nu0: number; nuEnd: number; nu: number; e: number; p: number; T: number
  rho0: number; nuk0: number[]; i: number; n: number; ref: ReturnType<typeof compact>
  hs: number[]; hp: number[]; hl: number[]; ha: number[]
  lam: number[]; c: number; aAir: number
}

function init(c: Cfg): Sim {
  const aAir = Math.min(0.999, Math.pow(10, c.logA))
  const ref = compact([aAir, 1 - aAir], P0, T0)
  const nu0 = 1 / ref.rho
  return {
    Y: ref.Y, nu0, nuEnd: nu0 * (1 - c.strain), nu: nu0, e: ref.Y[0] * en(0, P0, T0) + ref.Y[1] * en(1, P0, T0),
    p: P0, T: T0, rho0: ref.rho, nuk0: ref.nuk, i: 0, n: c.n, ref,
    hs: [0], hp: [0], hl: [ref.lam[0]], ha: [aAir], lam: [ref.lam[0], ref.lam[1]], c: ref.cPT, aAir,
  }
}

// one Lagrangian compression step, trapezoid p dnu, as compress_parcel() in the Python
function step(s: Sim) {
  if (s.i >= s.n) return
  const nuNew = s.nu - (s.nu - s.nuEnd) / (s.n - s.i)
  let pg = s.p, Tg = s.T, eNew = s.e
  for (let k = 0; k < 3; k++) {
    eNew = s.e - 0.5 * (s.p + pg) * (nuNew - s.nu)
    ;[pg, Tg] = ptEquilibrium(s.Y, nuNew, eNew, pg, s.T)
  }
  s.nu = nuNew; s.e = eNew; s.p = pg; s.T = Tg; s.i++
  const L = Math.log(s.nu / s.nu0)
  s.lam = [0, 1].map((k) => Math.log(vol(k, s.p, s.T) / s.nuk0[k]) / L)
  s.c = Math.sqrt(-(s.p - P0) / L / s.rho0)
  s.aAir = (s.Y[0] * vol(0, s.p, s.T)) / s.nu
  s.hs.push(-L); s.hp.push(s.p - P0); s.hl.push(s.lam[0]); s.ha.push(s.aAir)
}

function draw(ctx: CanvasRenderingContext2D, s: Sim, strain: number) {
  ctx.fillStyle = '#0b1220'; ctx.fillRect(0, 0, W, H)
  ctx.font = '11px sans-serif'
  // left: p - p0 vs volumetric strain
  const L = { x0: 60, x1: 330, y0: 30, y1: 370 }
  const sMax = -Math.log(1 - strain)
  const pW = s.rho0 * s.ref.cW ** 2 * sMax, pT = s.rho0 * s.ref.cPT ** 2 * sMax
  const pMax = Math.max(pW, ...s.hp) * 1.08
  const X = (v: number) => L.x0 + (v / sMax) * (L.x1 - L.x0)
  const Yp = (v: number) => L.y1 - (v / pMax) * (L.y1 - L.y0)
  ctx.strokeStyle = '#475569'; ctx.strokeRect(L.x0, L.y0, L.x1 - L.x0, L.y1 - L.y0)
  ctx.setLineDash([5, 4]); ctx.lineWidth = 1.5
  ctx.strokeStyle = '#fbbf24'; ctx.beginPath(); ctx.moveTo(X(0), Yp(0)); ctx.lineTo(X(sMax), Yp(pW)); ctx.stroke()
  ctx.setLineDash([])
  ctx.strokeStyle = '#f472b6'; ctx.lineWidth = 4; ctx.beginPath()
  s.hs.forEach((v, k) => { if (k === 0) ctx.moveTo(X(v), Yp(s.hp[k])); else ctx.lineTo(X(v), Yp(s.hp[k])) })
  ctx.stroke()
  ctx.setLineDash([5, 4]); ctx.lineWidth = 1.5
  ctx.strokeStyle = '#22d3ee'; ctx.beginPath(); ctx.moveTo(X(0), Yp(0)); ctx.lineTo(X(sMax), Yp(pT)); ctx.stroke()
  ctx.setLineDash([])
  ctx.fillStyle = '#f472b6'; ctx.beginPath(); ctx.arc(X(s.hs[s.hs.length - 1]), Yp(s.hp[s.hp.length - 1]), 4, 0, 7); ctx.fill()
  ctx.fillStyle = '#94a3b8'; ctx.textAlign = 'center'
  ctx.fillText('volumetric strain −ln(ν/ν0)', (L.x0 + L.x1) / 2, L.y1 + 28)
  ctx.fillText('0', X(0), L.y1 + 14); ctx.fillText(`${(sMax * 100).toFixed(2)}%`, X(sMax), L.y1 + 14)
  ctx.textAlign = 'right'
  ctx.fillText(pMax >= 1e5 ? `${(pMax / 1e5).toFixed(2)} bar` : `${(pMax / 1e3).toFixed(1)} kPa`, L.x0 - 4, L.y0 + 8)
  ctx.fillText('0', L.x0 - 4, L.y1)
  ctx.textAlign = 'left'; ctx.font = '12px sans-serif'
  ctx.fillStyle = '#e2e8f0'; ctx.fillText('p − p0', L.x0 + 6, L.y0 + 16)
  ctx.fillStyle = '#f472b6'; ctx.fillText('Newton PT parcel (measured)', L.x0 + 6, L.y0 + 32)
  ctx.fillStyle = '#22d3ee'; ctx.fillText('slope ρc² from eq.(54)', L.x0 + 6, L.y0 + 48)
  ctx.fillStyle = '#fbbf24'; ctx.fillText('slope ρc² Wood (isentropic)', L.x0 + 6, L.y0 + 64)

  // right top: lambda_air history vs eq.(53)
  const R = { x0: 390, x1: 660, y0: 30, y1: 190 }
  const lref = s.ref.lam[0]
  const lmin = Math.min(lref, ...s.hl) * 0.98, lmax = Math.max(lref, ...s.hl) * 1.02 + 1e-9
  const Xr = (k: number) => R.x0 + (k / s.n) * (R.x1 - R.x0)
  const Yl = (v: number) => R.y1 - ((v - lmin) / (lmax - lmin)) * (R.y1 - R.y0)
  ctx.strokeStyle = '#475569'; ctx.lineWidth = 1; ctx.strokeRect(R.x0, R.y0, R.x1 - R.x0, R.y1 - R.y0)
  ctx.setLineDash([5, 4]); ctx.strokeStyle = '#22d3ee'
  ctx.beginPath(); ctx.moveTo(R.x0, Yl(lref)); ctx.lineTo(R.x1, Yl(lref)); ctx.stroke(); ctx.setLineDash([])
  ctx.strokeStyle = '#4ade80'; ctx.lineWidth = 2; ctx.beginPath()
  s.hl.forEach((v, k) => { if (k === 0) ctx.moveTo(Xr(k), Yl(v)); else ctx.lineTo(Xr(k), Yl(v)) })
  ctx.stroke()
  ctx.font = '11px sans-serif'; ctx.fillStyle = '#94a3b8'; ctx.textAlign = 'right'
  ctx.fillText(lmax.toPrecision(4), R.x0 - 3, R.y0 + 8); ctx.fillText(lmin.toPrecision(4), R.x0 - 3, R.y1)
  ctx.textAlign = 'center'; ctx.fillText(`step (0 … ${s.n})`, (R.x0 + R.x1) / 2, R.y1 + 14)
  ctx.textAlign = 'left'; ctx.font = '12px sans-serif'
  ctx.fillStyle = '#4ade80'; ctx.fillText('λ_air measured: ln(ν_air/ν_air0)/ln(ν/ν0)', R.x0 + 4, R.y0 - 6)
  ctx.fillStyle = '#22d3ee'; ctx.fillText('eq.(53) at t=0', R.x1 - 92, Yl(lref) - 4)

  // right bottom: parcel picture
  const bx = 420, by = 225, bw = 210, bh0 = 130
  const frac = s.nu / s.nu0
  const vis = 1 - (1 - frac) / Math.max(strain, 1e-9) * 0.35
  const bh = bh0 * vis
  ctx.strokeStyle = '#475569'; ctx.strokeRect(bx, by, bw, bh0)
  const aDisp = Math.min(0.9, Math.sqrt(s.aAir))
  const airH = bh * aDisp
  ctx.fillStyle = '#1d4ed8'; ctx.fillRect(bx, by + bh0 - bh, bw, bh - airH)
  const dT = s.T - T0
  const heat = Math.max(0, Math.min(1, dT / 0.5))
  ctx.fillStyle = `rgb(${Math.round(150 + 105 * heat)},${Math.round(210 - 130 * heat)},${Math.round(255 - 200 * heat)})`
  ctx.fillRect(bx, by + bh0 - airH, bw, airH)
  ctx.fillStyle = '#64748b'; ctx.fillRect(bx - 6, by + bh0 - bh - 8, bw + 12, 8)
  ctx.fillStyle = '#e2e8f0'; ctx.font = '11px sans-serif'; ctx.textAlign = 'center'
  ctx.fillText('parcel: air (light, √α scale) + water (dark blue)', bx + bw / 2, by + bh0 + 16)
}

export function PtParcelCompressionRace() {
  const cvRef = useRef<HTMLCanvasElement>(null)
  const [cfg, setCfg] = useState<Cfg>({ logA: Math.log10(0.5), strain: 0.002, n: 100 })
  const [playing, setPlaying] = useState(false)
  const [, setTick] = useState(0)
  const sim = useRef<Sim>(init(cfg))
  const cfgRef = useRef(cfg)
  const playRef = useRef(playing)
  playRef.current = playing

  const reset = (patch: Partial<Cfg> = {}) => {
    const c = { ...cfgRef.current, ...patch }
    cfgRef.current = c; setCfg(c); sim.current = init(c); setTick((t) => t + 1)
  }

  useEffect(() => {
    let raf = 0, frame = 0
    const loop = () => {
      const s = sim.current
      if (playRef.current) {
        step(s)
        if (s.i >= s.n) setPlaying(false)
      }
      const ctx = cvRef.current?.getContext('2d')
      if (ctx) draw(ctx, s, cfgRef.current.strain)
      if (++frame % 12 === 0) setTick((t) => t + 1)
      raf = requestAnimationFrame(loop)
    }
    raf = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(raf)
  }, [])

  const s = sim.current
  const aAir0 = Math.min(0.999, Math.pow(10, cfg.logA))
  const err = (a: number, b: number) => `${(((a - b) / Math.abs(b)) * 100).toFixed(2)}%`
  const btn = { whiteSpace: 'nowrap' as const, padding: '6px 10px', borderRadius: 6, background: '#1e293b', color: '#e2e8f0', border: '1px solid #475569' }
  return (
    <div style={{ border: '1px solid #334155', borderRadius: 12, padding: 12, margin: '1.5rem 0', background: '#0b1220', color: '#e2e8f0' }}>
      <canvas ref={cvRef} width={W} height={H} style={{ width: '100%', height: 'auto', display: 'block', borderRadius: 8 }} />
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(160px,1fr))', gap: 10, marginTop: 10, fontSize: 14 }}>
        <label>
          α_air: {aAir0 < 0.01 ? aAir0.toExponential(1) : aAir0.toFixed(3)}
          <input type="range" min={-4} max={Math.log10(0.999)} step={0.01} value={cfg.logA} onChange={(e) => { setPlaying(false); reset({ logA: Number(e.target.value) }) }} style={{ width: '100%' }} />
        </label>
        <label>
          Total strain: {(cfg.strain * 100).toFixed(2)}%
          <input type="range" min={-4} max={Math.log10(0.05)} step={0.01} value={Math.log10(cfg.strain)} onChange={(e) => { setPlaying(false); reset({ strain: Math.pow(10, Number(e.target.value)) }) }} style={{ width: '100%' }} />
        </label>
        <label>
          Steps n: {cfg.n}
          <input type="range" min={20} max={400} step={10} value={cfg.n} onChange={(e) => { setPlaying(false); reset({ n: Number(e.target.value) }) }} style={{ width: '100%' }} />
        </label>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'end' }}>
          <button style={btn} onClick={() => { if (s.i >= s.n) reset(); setPlaying(!playing) }}>{playing ? 'Pause' : 'Play'}</button>
          <button style={btn} onClick={() => { setPlaying(false); step(s); setTick((t) => t + 1) }}>Step</button>
          <button style={btn} onClick={() => { setPlaying(false); reset() }}>Reset</button>
        </div>
      </div>
      <div style={{ fontFamily: 'monospace', fontSize: 13, marginTop: 8, lineHeight: 1.6 }}>
        step {s.i}/{s.n} · p = {s.p.toFixed(1)} Pa · T = {s.T.toFixed(4)} K · α_air: {aAir0.toPrecision(4)} → {s.aAir.toPrecision(5)}
        <br />
        <span style={{ color: '#4ade80' }}>λ_air measured {s.lam[0].toFixed(5)}</span> vs <span style={{ color: '#22d3ee' }}>eq.(53) {s.ref.lam[0].toFixed(5)}</span> ({err(s.lam[0], s.ref.lam[0])}) · λ_water measured {s.lam[1].toExponential(2)} vs {s.ref.lam[1].toExponential(2)}
        <br />
        <span style={{ color: '#f472b6' }}>c measured {s.c.toFixed(3)} m/s</span> vs <span style={{ color: '#22d3ee' }}>eq.(54) {s.ref.cPT.toFixed(3)}</span> ({err(s.c, s.ref.cPT)}) · <span style={{ color: '#fbbf24' }}>Wood {s.ref.cW.toFixed(3)}</span>
      </div>
    </div>
  )
}
