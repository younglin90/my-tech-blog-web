'use client'

import { useCallback, useEffect, useRef, useState } from 'react'

const W = 680
const H = 460
const SLAB = { x0: 50, y0: 30, w: 580, h: 150 }
const PLOT = { x0: 70, y0: 230, w: 560, h: 180 }
const TABLE = [0.1, 0.3, 1, 3, 10, 30]
const MAXP = 6000
const chen = (r: number) => (0.75 * r) / (0.75 * r + 1)

type Run = {
  r: number
  x: Float64Array; y: Float64Array; mu: Float64Array; alive: Uint8Array
  nAct: number; injected: number; cold: number; hot: number; events: number
  segs: number[]
}
type Pt = { r: number; k: number }

function newRun(r: number): Run {
  return {
    r, x: new Float64Array(MAXP), y: new Float64Array(MAXP), mu: new Float64Array(MAXP), alive: new Uint8Array(MAXP),
    nAct: 0, injected: 0, cold: 0, hot: 0, events: 0, segs: [],
  }
}

// one Monte Carlo generation: inject `rate` phonons at the hot wall, every live phonon makes one free flight
function generation(run: Run, rate: number, N: number) {
  const { x, y, mu, alive } = run
  let add = Math.min(rate, N - run.injected)
  for (let i = 0; i < MAXP && add > 0; i++) {
    if (alive[i]) continue
    alive[i] = 1; x[i] = 0; y[i] = Math.random(); mu[i] = Math.sqrt(Math.random())
    run.injected++; run.nAct++; add--
  }
  const segs: number[] = []
  for (let i = 0; i < MAXP; i++) {
    if (!alive[i]) continue
    const s = -Math.log(Math.random())
    const xn = x[i] + mu[i] * s
    const sinT = Math.sqrt(Math.max(0, 1 - mu[i] * mu[i]))
    const yn = y[i] + (sinT * Math.cos(2 * Math.PI * Math.random()) * s) / Math.max(run.r, 1)
    if (segs.length < 1600) segs.push(x[i], y[i], Math.min(Math.max(xn, 0), run.r), yn, xn >= run.r ? 1 : xn <= 0 ? 2 : 0)
    run.events++
    if (xn >= run.r) { alive[i] = 0; run.cold++; run.nAct-- }
    else if (xn <= 0) { alive[i] = 0; run.hot++; run.nAct-- }
    else { x[i] = xn; y[i] = yn - Math.floor(yn); mu[i] = 2 * Math.random() - 1 }
  }
  run.segs = segs
}

export function PhononSlabMonteCarloRace() {
  const cvRef = useRef<HTMLCanvasElement>(null)
  const [logR, setLogR] = useState(0)
  const [N, setN] = useState(20000)
  const [rate, setRate] = useState(150)
  const [playing, setPlaying] = useState(false)
  const [sweep, setSweep] = useState(false)
  const [, setTick] = useState(0)
  const r = Math.pow(10, logR)
  const run = useRef<Run>(newRun(r))
  const pts = useRef<Pt[]>([])
  const cfg = useRef({ N, rate, sweep, idx: 0 })
  cfg.current.N = N; cfg.current.rate = rate; cfg.current.sweep = sweep

  const draw = useCallback(() => {
    const cv = cvRef.current
    if (!cv) return
    const ctx = cv.getContext('2d')!
    const R = run.current
    ctx.fillStyle = '#0b1220'
    ctx.fillRect(0, 0, W, H)
    // slab
    ctx.fillStyle = '#111c33'
    ctx.fillRect(SLAB.x0, SLAB.y0, SLAB.w, SLAB.h)
    ctx.fillStyle = '#ef4444'; ctx.fillRect(SLAB.x0 - 8, SLAB.y0, 8, SLAB.h)
    ctx.fillStyle = '#3b82f6'; ctx.fillRect(SLAB.x0 + SLAB.w, SLAB.y0, 8, SLAB.h)
    ctx.font = '12px sans-serif'
    ctx.fillStyle = '#fca5a5'; ctx.fillText('hot wall (emits)', SLAB.x0 - 8, SLAB.y0 - 8)
    ctx.fillStyle = '#93c5fd'; ctx.fillText('cold wall (absorbs)', SLAB.x0 + SLAB.w - 100, SLAB.y0 - 8)
    ctx.fillStyle = '#e2e8f0'; ctx.fillText(`L = ${R.r.toFixed(2)} λ`, SLAB.x0 + SLAB.w / 2 - 30, SLAB.y0 - 8)
    const sx = SLAB.w / R.r
    const s = R.segs
    for (let i = 0; i < s.length; i += 5) {
      const a = SLAB.x0 + s[i] * sx, b = SLAB.y0 + s[i + 1] * SLAB.h
      const c = SLAB.x0 + s[i + 2] * sx, d = SLAB.y0 + Math.min(Math.max(s[i + 3], -0.05), 1.05) * SLAB.h
      ctx.strokeStyle = s[i + 4] === 1 ? 'rgba(96,165,250,0.9)' : s[i + 4] === 2 ? 'rgba(248,113,113,0.9)' : 'rgba(226,232,240,0.25)'
      ctx.beginPath(); ctx.moveTo(a, b); ctx.lineTo(c, d); ctx.stroke()
    }
    // readout
    const fin = R.cold + R.hot
    const T = fin ? R.cold / fin : 0
    const k = 0.75 * R.r * T
    ctx.fillStyle = '#e2e8f0'
    ctx.font = '13px monospace'
    ctx.fillText(`injected ${R.injected}/${cfg.current.N}  in flight ${R.nAct}  → cold ${R.cold}  ← hot ${R.hot}`, SLAB.x0, SLAB.y0 + SLAB.h + 20)
    ctx.fillText(`T = ${T.toFixed(4)}  events/phonon = ${(fin ? R.events / Math.max(R.injected, 1) : 0).toFixed(1)}  k/k_b = 0.75·(L/λ)·T = ${k.toFixed(3)}  Chen ${chen(R.r).toFixed(3)}`, SLAB.x0, SLAB.y0 + SLAB.h + 38)
    // plot
    const X = (lr: number) => PLOT.x0 + ((lr + 1) / 2.6) * PLOT.w
    const Y = (v: number) => PLOT.y0 + PLOT.h - v * PLOT.h
    ctx.strokeStyle = '#475569'; ctx.strokeRect(PLOT.x0, PLOT.y0, PLOT.w, PLOT.h)
    ctx.font = '11px sans-serif'; ctx.fillStyle = '#94a3b8'
    for (const t of [0.1, 0.3, 1, 3, 10, 30]) ctx.fillText(String(t), X(Math.log10(t)) - 6, PLOT.y0 + PLOT.h + 14)
    for (const v of [0, 0.25, 0.5, 0.75, 1]) ctx.fillText(v.toFixed(2), PLOT.x0 - 32, Y(v) + 4)
    ctx.fillText('L / λ (log)', PLOT.x0 + PLOT.w / 2 - 20, PLOT.y0 + PLOT.h + 30)
    ctx.fillText('k_film / k_bulk', PLOT.x0, PLOT.y0 - 6)
    ctx.strokeStyle = '#34d399'; ctx.lineWidth = 2; ctx.beginPath()
    for (let i = 0; i <= 120; i++) {
      const lr = -1 + 2.6 * (i / 120)
      const xx = X(lr), yy = Y(chen(Math.pow(10, lr)))
      if (i) ctx.lineTo(xx, yy); else ctx.moveTo(xx, yy)
    }
    ctx.stroke(); ctx.lineWidth = 1
    ctx.fillStyle = '#34d399'; ctx.fillText('Chen: 0.75(L/λ) / (0.75(L/λ)+1)', PLOT.x0 + PLOT.w - 200, PLOT.y0 + PLOT.h - 10)
    for (const p of pts.current) {
      ctx.fillStyle = '#fbbf24'
      ctx.beginPath(); ctx.arc(X(Math.log10(p.r)), Y(p.k), 5, 0, 2 * Math.PI); ctx.fill()
    }
    if (fin > 0) {
      // running estimate with 1-sigma binomial error bar
      const sig = 0.75 * R.r * Math.sqrt((T * (1 - T)) / fin)
      const xx = X(Math.log10(R.r))
      ctx.strokeStyle = '#f472b6'
      ctx.beginPath(); ctx.moveTo(xx, Y(Math.min(k + sig, 1.05))); ctx.lineTo(xx, Y(Math.max(k - sig, 0))); ctx.stroke()
      ctx.fillStyle = '#f472b6'
      ctx.beginPath(); ctx.arc(xx, Y(Math.min(k, 1.05)), 4, 0, 2 * Math.PI); ctx.fill()
    }
    ctx.fillStyle = '#fbbf24'; ctx.fillText('● finished runs', PLOT.x0 + 8, PLOT.y0 + 14)
    ctx.fillStyle = '#f472b6'; ctx.fillText('● current run ±1σ', PLOT.x0 + 100, PLOT.y0 + 14)
  }, [])

  const reset = useCallback((rr: number, clearPts = true) => {
    run.current = newRun(rr)
    if (clearPts) pts.current = []
    draw()
    setTick((v) => v + 1)
  }, [draw])

  const advance = useCallback(() => {
    const R = run.current
    const done = R.injected >= cfg.current.N && R.nAct === 0
    if (done) {
      if (cfg.current.sweep && cfg.current.idx < TABLE.length - 1) {
        cfg.current.idx++
        const nr = TABLE[cfg.current.idx]
        setLogR(Math.log10(nr))
        run.current = newRun(nr)
        return true
      }
      return false
    }
    generation(R, cfg.current.rate, cfg.current.N)
    if (R.injected >= cfg.current.N && R.nAct === 0) {
      const fin = R.cold + R.hot
      pts.current = pts.current.filter((p) => Math.abs(p.r - R.r) > 1e-9).concat({ r: R.r, k: (0.75 * R.r * R.cold) / fin })
    }
    return true
  }, [])

  useEffect(() => { draw() }, [draw])

  useEffect(() => {
    if (!playing) return
    let raf = 0
    let f = 0
    const loop = () => {
      const more = advance()
      draw()
      if (++f % 12 === 0 || !more) setTick((v) => v + 1)
      if (!more) { setPlaying(false); setSweep(false); return }
      raf = requestAnimationFrame(loop)
    }
    raf = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(raf)
  }, [playing, advance, draw])

  return (
    <div style={{ border: '1px solid #334155', borderRadius: 12, padding: 12, margin: '1.5rem 0', background: '#0b1220', color: '#e2e8f0' }}>
      <canvas ref={cvRef} width={W} height={H} style={{ width: '100%', height: 'auto', display: 'block', borderRadius: 8 }} />
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(160px,1fr))', gap: 10, marginTop: 10, fontSize: 14 }}>
        <label>
          L/λ = {r.toFixed(2)}
          <input type="range" min={-1} max={1.5} step={0.05} value={logR} onChange={(e) => { const v = Number(e.target.value); setLogR(v); setPlaying(false); setSweep(false); reset(Math.pow(10, v), false) }} style={{ width: '100%' }} />
        </label>
        <label>
          phonons n = {N}
          <input type="range" min={1000} max={50000} step={1000} value={N} onChange={(e) => { setN(Number(e.target.value)); setPlaying(false); reset(r, false) }} style={{ width: '100%' }} />
        </label>
        <label>
          injected per frame = {rate}
          <input type="range" min={5} max={600} step={5} value={rate} onChange={(e) => setRate(Number(e.target.value))} style={{ width: '100%' }} />
        </label>
      </div>
      <div style={{ display: 'flex', gap: 8, marginTop: 8, flexWrap: 'wrap', alignItems: 'center' }}>
        <button onClick={() => setPlaying((v) => !v)}>{playing ? 'Pause' : 'Play'}</button>
        <button onClick={() => { advance(); draw(); setTick((v) => v + 1) }}>Step</button>
        <button onClick={() => { setPlaying(false); setSweep(false); reset(r) }}>Reset</button>
        <button onClick={() => { cfg.current.idx = 0; setSweep(true); setLogR(Math.log10(TABLE[0])); reset(TABLE[0]); setPlaying(true) }}>Run code table (6 cases)</button>
        <span style={{ fontSize: 13, color: '#94a3b8' }}>default L/λ = 1, n = 20000 → T ≈ 0.558, k/k_b ≈ 0.42</span>
      </div>
    </div>
  )
}
