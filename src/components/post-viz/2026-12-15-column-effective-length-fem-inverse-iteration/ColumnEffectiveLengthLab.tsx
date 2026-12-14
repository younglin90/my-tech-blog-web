'use client'
import { useEffect, useRef, useState } from 'react'

const W = 720
const H = 420
type Bc = 'PP' | 'FF' | 'FP' | 'FX'
const KFP = 4.493409457909064
const CASES: Record<Bc, { label: string; K: number; color: string; mode: (s: number) => number }> = {
  PP: { label: 'pinned–pinned', K: 1, color: '#38bdf8', mode: (s) => Math.sin(Math.PI * s) },
  FF: { label: 'fixed–free', K: 2, color: '#f472b6', mode: (s) => 1 - Math.cos((Math.PI * s) / 2) },
  FP: {
    label: 'fixed–pinned',
    K: Math.PI / KFP,
    color: '#a3e635',
    mode: (s) => (Math.sin(KFP * s) - KFP * Math.cos(KFP * s) - KFP * s + KFP) / 6.0,
  },
  FX: { label: 'fixed–fixed', K: 0.5, color: '#fbbf24', mode: (s) => (1 - Math.cos(2 * Math.PI * s)) / 2 },
}
const ORDER: Bc[] = ['FF', 'PP', 'FP', 'FX']
const NS = 200

function sampled(bc: Bc) {
  const f = CASES[bc].mode
  const v = Array.from({ length: NS + 1 }, (_, i) => f(i / NS))
  const m = Math.max(...v.map(Math.abs))
  const vn = v.map((x) => x / m)
  const infl: number[] = []
  for (let i = 1; i < NS - 1; i++) {
    const a = vn[i - 1] - 2 * vn[i] + vn[i + 1]
    const b = vn[i] - 2 * vn[i + 1] + vn[i + 2]
    if (a * b < 0) infl.push((i + 0.5 + Math.abs(a) / (Math.abs(a) + Math.abs(b))) / NS)
  }
  return { vn, infl }
}

export function ColumnEffectiveLengthLab() {
  const [bc, setBc] = useState<Bc>('FF')
  const [load, setLoad] = useState(0.2)
  const [d0, setD0] = useState(0.01)
  const [playing, setPlaying] = useState(false)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const loadRef = useRef(load)
  const stRef = useRef({ bc, d0, playing })
  stRef.current = { bc, d0, playing }

  useEffect(() => {
    loadRef.current = load
  }, [load])

  useEffect(() => {
    let raf = 0
    let frame = 0
    const draw = () => {
      const cv = canvasRef.current
      const ctx = cv?.getContext('2d')
      if (!cv || !ctx) return
      const { bc, d0, playing } = stRef.current
      const c = CASES[bc]
      const pcr = 1 / (c.K * c.K) // in units of P_E = pi^2 EI / L^2
      if (playing) {
        loadRef.current = Math.min(loadRef.current + 0.004 * pcr, 4.5)
        if (++frame % 10 === 0) setLoad(loadRef.current)
      }
      const P = loadRef.current
      const ratio = P / pcr
      const buckled = ratio >= 1
      const amp = buckled ? Infinity : 1 / (1 - ratio)
      ctx.fillStyle = '#0b1220'
      ctx.fillRect(0, 0, W, H)

      // ---- left: column (vertical, base at bottom) ----
      const x0 = 150
      const yb = 360
      const Lpx = 150
      const { vn, infl } = sampled(bc)
      const defl = Math.min(d0 * amp, 0.28)
      if (bc === 'FF') {
        ctx.setLineDash([5, 5])
        ctx.strokeStyle = 'rgba(244,114,182,0.45)'
        ctx.lineWidth = 3
        ctx.beginPath()
        for (let i = 0; i <= NS; i++) {
          const s = i / NS
          const y = yb - Lpx - s * Lpx
          const xx = x0 + defl * Lpx * vn[NS - i] * 1.0
          if (i === 0) ctx.moveTo(xx, y)
          else ctx.lineTo(xx, y)
        }
        ctx.stroke()
        ctx.setLineDash([])
      }
      ctx.strokeStyle = 'rgba(148,163,184,0.35)'
      ctx.lineWidth = 1
      ctx.beginPath()
      ctx.moveTo(x0, yb)
      ctx.lineTo(x0, yb - Lpx)
      ctx.stroke()
      ctx.strokeStyle = buckled ? '#ef4444' : c.color
      ctx.lineWidth = 5
      ctx.beginPath()
      for (let i = 0; i <= NS; i++) {
        const y = yb - (i / NS) * Lpx
        const xx = x0 + defl * Lpx * vn[i]
        if (i === 0) ctx.moveTo(xx, y)
        else ctx.lineTo(xx, y)
      }
      ctx.stroke()
      // supports
      const fixedBase = bc !== 'PP'
      ctx.fillStyle = '#64748b'
      if (fixedBase) ctx.fillRect(x0 - 30, yb, 60, 10)
      else {
        ctx.beginPath()
        ctx.moveTo(x0, yb)
        ctx.lineTo(x0 - 12, yb + 16)
        ctx.lineTo(x0 + 12, yb + 16)
        ctx.fill()
      }
      const topX = x0 + defl * Lpx * vn[NS]
      const yt = yb - Lpx
      if (bc === 'FX') ctx.fillRect(x0 - 30, yt - 10, 60, 10)
      else if (bc === 'PP' || bc === 'FP') {
        ctx.beginPath()
        ctx.moveTo(x0, yt)
        ctx.lineTo(x0 - 12, yt - 16)
        ctx.lineTo(x0 + 12, yt - 16)
        ctx.fill()
      }
      // load arrow
      ctx.strokeStyle = '#e2e8f0'
      ctx.fillStyle = '#e2e8f0'
      ctx.lineWidth = 2
      const ax = bc === 'FF' ? topX : x0
      const ay = bc === 'FX' || bc === 'PP' || bc === 'FP' ? yt - 18 : yt
      ctx.beginPath()
      ctx.moveTo(ax, ay - 40)
      ctx.lineTo(ax, ay - 4)
      ctx.stroke()
      ctx.beginPath()
      ctx.moveTo(ax, ay)
      ctx.lineTo(ax - 6, ay - 10)
      ctx.lineTo(ax + 6, ay - 10)
      ctx.fill()
      ctx.font = '12px sans-serif'
      ctx.fillText(`P = ${P.toFixed(2)} P_E`, ax + 10, ay - 28)
      // inflection points & effective length bracket
      let lo = 0
      let hi = 1
      if (bc === 'PP') {
        lo = 0
        hi = 1
      } else if (bc === 'FF') {
        lo = 0
        hi = 2
      } else if (bc === 'FP') {
        lo = infl[0] ?? 0.3
        hi = 1
      } else {
        lo = infl[0] ?? 0.25
        hi = infl[1] ?? 0.75
      }
      ctx.fillStyle = '#fde047'
      for (const s of infl) {
        ctx.beginPath()
        ctx.arc(x0 + defl * Lpx * vn[Math.round(s * NS)], yb - s * Lpx, 5, 0, 2 * Math.PI)
        ctx.fill()
      }
      const bx = x0 + 70
      ctx.strokeStyle = '#fde047'
      ctx.lineWidth = 2
      ctx.beginPath()
      ctx.moveTo(bx - 6, yb - lo * Lpx)
      ctx.lineTo(bx, yb - lo * Lpx)
      ctx.lineTo(bx, yb - hi * Lpx)
      ctx.lineTo(bx - 6, yb - hi * Lpx)
      ctx.stroke()
      ctx.fillStyle = '#fde047'
      ctx.fillText(`Le = ${(hi - lo).toFixed(3)} L`, bx + 8, yb - ((lo + hi) / 2) * Lpx + 4)
      ctx.fillStyle = '#94a3b8'
      ctx.fillText('L', x0 - 50, yb - Lpx / 2)
      ctx.fillText('● inflection (M = 0)', 20, 24)
      if (bc === 'FF') ctx.fillText('dashed: mirror image → pinned–pinned of 2L', 20, 42)

      // ---- right: amplification curves ----
      const gx = 380
      const gy = 30
      const gw = 310
      const gh = 320
      const Pmax = 4.5
      const Amax = 10
      const X = (p: number) => gx + (p / Pmax) * gw
      const Y = (a: number) => gy + gh - (Math.min(a, Amax) / Amax) * gh
      ctx.strokeStyle = '#334155'
      ctx.lineWidth = 1
      ctx.strokeRect(gx, gy, gw, gh)
      ctx.fillStyle = '#94a3b8'
      for (let p = 0; p <= 4; p++) {
        ctx.fillText(String(p), X(p) - 3, gy + gh + 14)
      }
      for (let a = 0; a <= 10; a += 2) ctx.fillText(String(a), gx - 18, Y(a) + 4)
      ctx.fillText('P / P_E   (P_E = π²EI/L²)', gx + 90, gy + gh + 30)
      ctx.save()
      ctx.translate(gx - 30, gy + gh / 2 + 30)
      ctx.rotate(-Math.PI / 2)
      ctx.fillText('δ / δ₀ = 1/(1 − P/P_cr)', 0, 0)
      ctx.restore()
      for (const k of ORDER) {
        const cc = CASES[k]
        const pc = 1 / (cc.K * cc.K)
        ctx.strokeStyle = cc.color
        ctx.globalAlpha = k === bc ? 1 : 0.35
        ctx.lineWidth = k === bc ? 2.5 : 1.5
        ctx.beginPath()
        let first = true
        for (let p = 0; p < pc * 0.995 && p <= Pmax; p += 0.005) {
          const a = 1 / (1 - p / pc)
          if (a > Amax) break
          if (first) ctx.moveTo(X(p), Y(a))
          else ctx.lineTo(X(p), Y(a))
          first = false
        }
        ctx.stroke()
        ctx.setLineDash([3, 4])
        ctx.beginPath()
        ctx.moveTo(X(pc), gy)
        ctx.lineTo(X(pc), gy + gh)
        ctx.stroke()
        ctx.setLineDash([])
        ctx.globalAlpha = 1
      }
      if (!buckled) {
        ctx.fillStyle = '#fff'
        ctx.beginPath()
        ctx.arc(X(P), Y(amp), 5, 0, 2 * Math.PI)
        ctx.fill()
      }
      ctx.fillStyle = buckled ? '#ef4444' : '#e2e8f0'
      ctx.font = '13px monospace'
      ctx.fillText(`K = ${c.K.toFixed(3)}   P_cr = ${pcr.toFixed(3)} P_E`, gx + 8, gy + 18)
      ctx.fillText(
        buckled ? 'P ≥ P_cr : BUCKLED' : `P/P_cr = ${ratio.toFixed(3)}   δ/δ₀ = ${amp.toFixed(2)}`,
        gx + 8,
        gy + 36,
      )
      raf = requestAnimationFrame(draw)
    }
    raf = requestAnimationFrame(draw)
    return () => cancelAnimationFrame(raf)
  }, [])

  const c = CASES[bc]
  return (
    <div className="my-6 rounded-lg border border-slate-700 bg-slate-900 p-3 text-sm text-slate-200">
      <canvas ref={canvasRef} width={W} height={H} className="w-full rounded" />
      <div className="mt-3 flex flex-wrap items-center gap-2">
        {ORDER.map((k) => (
          <button
            key={k}
            onClick={() => {
              setBc(k)
              setPlaying(false)
              loadRef.current = 0
              setLoad(0)
            }}
            className={`rounded px-2 py-1 ${k === bc ? 'bg-slate-200 text-slate-900' : 'bg-slate-700'}`}
            style={{ borderLeft: `4px solid ${CASES[k].color}` }}
          >
            {CASES[k].label}
          </button>
        ))}
      </div>
      <div className="mt-3 grid gap-2 sm:grid-cols-2">
        <label className="flex items-center gap-2">
          P / P_E
          <input
            type="range"
            min={0}
            max={4.5}
            step={0.01}
            value={load}
            onChange={(e) => {
              setPlaying(false)
              setLoad(+e.target.value)
            }}
            className="flex-1"
          />
          <span className="w-12 font-mono">{load.toFixed(2)}</span>
        </label>
        <label className="flex items-center gap-2">
          imperfection δ₀/L
          <input type="range" min={0.002} max={0.03} step={0.001} value={d0} onChange={(e) => setD0(+e.target.value)} className="flex-1" />
          <span className="w-12 font-mono">{d0.toFixed(3)}</span>
        </label>
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        <button onClick={() => setPlaying((p) => !p)} className="rounded bg-sky-600 px-3 py-1">
          {playing ? 'Pause' : 'Play (ramp load)'}
        </button>
        <button
          onClick={() => {
            setPlaying(false)
            loadRef.current = 0
            setLoad(0)
          }}
          className="rounded bg-slate-700 px-3 py-1"
        >
          Reset
        </button>
        <span className="self-center text-slate-400">
          {c.label}: effective length K = {c.K.toFixed(3)}, P_cr = π²EI/(KL)²
        </span>
      </div>
    </div>
  )
}
