'use client'
import { useEffect, useRef, useState } from 'react'

const W = 720
const H = 440
const NSTEP = 2000
const PER_FRAME = 20

type Run = { r: number; k: number; vj: number; tb: number; h: number; i: number; U: number; X: number; pts: [number, number][]; uh: number[]; y2: number }

function makeRun(q: number, r: number, cd: number, cb: number): Run {
  const tb = cb * Math.sqrt(r)
  return { r, k: (2 * cd) / (Math.PI * r), vj: Math.sqrt(q / r), tb, h: tb / NSTEP, i: 0, U: 0, X: 0, pts: [[0, 0]], uh: [0], y2: NaN }
}

const rhs = (U: number, k: number) => k * (1 - U) * (1 - U)

function stepRun(s: Run) {
  if (s.i >= NSTEP) return
  const { h, k } = s
  const a1 = rhs(s.U, k)
  const a2 = rhs(s.U + 0.5 * h * a1, k)
  const a3 = rhs(s.U + 0.5 * h * a2, k)
  const a4 = rhs(s.U + h * a3, k)
  const Un = s.U + (h * (a1 + 2 * a2 + 2 * a3 + a4)) / 6
  const Xo = s.X
  const Yo = s.vj * s.i * h
  s.X += 0.5 * h * (s.U + Un)
  s.U = Un
  s.i++
  const Y = s.vj * s.i * h
  if (Xo < 2 && s.X >= 2) s.y2 = Yo + ((Y - Yo) * (2 - Xo)) / (s.X - Xo)
  s.pts.push([s.X, Y])
  if (s.i % 20 === 0) s.uh.push(s.U)
}

const COLORS = ['#38bdf8', '#f472b6']

export function JicTrajectoryRk4Race() {
  const [q, setQ] = useState(20)
  const [rA, setRA] = useState(50)
  const [rB, setRB] = useState(800)
  const [cd, setCd] = useState(1.674)
  const [cb, setCb] = useState(3.44)
  const [playing, setPlaying] = useState(false)
  const [tick, setTick] = useState(0)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const runs = useRef<Run[]>([])
  const playRef = useRef(playing)
  playRef.current = playing
  const qRef = useRef(q)
  qRef.current = q

  const reset = () => {
    runs.current = [makeRun(q, rA, cd, cb), makeRun(q, rB, cd, cb)]
    setTick((t) => t + 1)
  }
  useEffect(reset, [q, rA, rB, cd, cb]) // eslint-disable-line react-hooks/exhaustive-deps

  const advance = (n: number) => {
    for (const s of runs.current) for (let j = 0; j < n; j++) stepRun(s)
  }

  useEffect(() => {
    let raf = 0
    let frame = 0
    const loop = () => {
      if (playRef.current) {
        advance(PER_FRAME)
        if (runs.current.every((s) => s.i >= NSTEP)) setPlaying(false)
      }
      drawAll()
      if (++frame % 12 === 0) setTick((t) => t + 1)
      raf = requestAnimationFrame(loop)
    }
    raf = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(raf)
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  const drawAll = () => {
    const cv = canvasRef.current
    const ctx = cv?.getContext('2d')
    if (!cv || !ctx || runs.current.length < 2) return
    const q = qRef.current
    ctx.fillStyle = '#08111f'
    ctx.fillRect(0, 0, W, H)
    ctx.font = '11px sans-serif'
    // left panel: trajectory
    const L = { x: 46, y: 16, w: 400, h: 380 }
    const yMax = Math.max(8, 1.15 * Math.max(...runs.current.map((s) => s.vj * s.tb)))
    const xMax = 8
    const px = (x: number) => L.x + (x / xMax) * L.w
    const py = (y: number) => L.y + L.h - (y / yMax) * L.h
    ctx.strokeStyle = '#475569'
    ctx.strokeRect(L.x, L.y, L.w, L.h)
    ctx.fillStyle = '#94a3b8'
    for (let x = 0; x <= xMax; x += 2) ctx.fillText(String(x), px(x) - 3, L.y + L.h + 14)
    const ys = yMax > 30 ? 10 : 5
    for (let y = 0; y <= yMax; y += ys) ctx.fillText(String(y), L.x - 22, py(y) + 4)
    ctx.fillText('x/d', L.x + L.w - 20, L.y + L.h + 28)
    ctx.fillText('y/d', 8, L.y + 10)
    ctx.strokeStyle = '#fbbf24'
    ctx.setLineDash([5, 4])
    ctx.beginPath()
    for (let i = 0; i <= 80; i++) {
      const x = (i / 80) * xMax
      const y = Math.min(1.37 * Math.sqrt(q * x), yMax)
      if (i === 0) ctx.moveTo(px(x), py(y))
      else ctx.lineTo(px(x), py(y))
    }
    ctx.stroke()
    ctx.setLineDash([])
    ctx.strokeStyle = 'rgba(148,163,184,0.4)'
    ctx.beginPath()
    ctx.moveTo(px(2), L.y)
    ctx.lineTo(px(2), L.y + L.h)
    ctx.stroke()
    runs.current.forEach((s, c) => {
      ctx.strokeStyle = COLORS[c]
      ctx.lineWidth = 2.5
      ctx.beginPath()
      s.pts.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(px(x), py(y)) : ctx.lineTo(px(Math.min(x, xMax)), py(y))))
      ctx.stroke()
      const [x, y] = s.pts[s.pts.length - 1]
      ctx.fillStyle = COLORS[c]
      ctx.beginPath()
      ctx.arc(px(Math.min(x, xMax)), py(y), s.i >= NSTEP ? 7 : 4, 0, 6.29)
      ctx.fill()
    })
    ctx.lineWidth = 1
    ctx.fillStyle = '#fbbf24'
    ctx.fillText('- - 1.37√(q x/d)', L.x + 8, L.y + 14)
    // right panel: U history
    const R = { x: 500, y: 16, w: 205, h: 180 }
    ctx.strokeStyle = '#475569'
    ctx.strokeRect(R.x, R.y, R.w, R.h)
    ctx.fillStyle = '#94a3b8'
    ctx.fillText('u_l/u_g vs τ/τ_b', R.x + 4, R.y + 12)
    ctx.fillText('0', R.x - 10, R.y + R.h)
    ctx.fillText('0.5', R.x - 22, R.y + 4)
    runs.current.forEach((s, c) => {
      ctx.strokeStyle = COLORS[c]
      ctx.lineWidth = 2
      ctx.beginPath()
      const nTot = NSTEP / 20
      s.uh.forEach((u, i) => {
        const X = R.x + (i / nTot) * R.w
        const Y = R.y + R.h - (u / 0.5) * R.h
        if (i === 0) ctx.moveTo(X, Y)
        else ctx.lineTo(X, Y)
      })
      ctx.stroke()
    })
    ctx.lineWidth = 1
    // small-U limit marker for x_b
    const R2 = { x: 500, y: 226, w: 205, h: 170 }
    ctx.strokeStyle = '#475569'
    ctx.strokeRect(R2.x, R2.y, R2.w, R2.h)
    ctx.fillStyle = '#94a3b8'
    ctx.fillText('x/d vs τ/τ_b  (target 6.30 = linear limit)', R2.x + 4, R2.y + 12)
    const lim = (cd * cb * cb) / Math.PI
    const xs = Math.max(lim, 6.5) * 1.1
    ctx.strokeStyle = '#fbbf24'
    ctx.setLineDash([3, 3])
    ctx.beginPath()
    ctx.moveTo(R2.x, R2.y + R2.h - (lim / xs) * R2.h)
    ctx.lineTo(R2.x + R2.w, R2.y + R2.h - (lim / xs) * R2.h)
    ctx.stroke()
    ctx.setLineDash([])
    runs.current.forEach((s, c) => {
      ctx.strokeStyle = COLORS[c]
      ctx.lineWidth = 2
      ctx.beginPath()
      for (let i = 0; i < s.pts.length; i += 20) {
        const X = R2.x + (i / NSTEP) * R2.w
        const Y = R2.y + R2.h - (s.pts[i][0] / xs) * R2.h
        if (i === 0) ctx.moveTo(X, Y)
        else ctx.lineTo(X, Y)
      }
      ctx.stroke()
    })
    ctx.lineWidth = 1
  }

  void tick
  const rows = runs.current.map((s, c) => {
    const [x, y] = s.pts[s.pts.length - 1]
    const corr = 1.37 * Math.sqrt(q * 2)
    return (
      <tr key={c} style={{ color: COLORS[c] }}>
        <td>{s.r}</td>
        <td>{(s.i / NSTEP).toFixed(2)}</td>
        <td>{x.toFixed(2)}</td>
        <td>{y.toFixed(2)}</td>
        <td>{(y / Math.sqrt(q)).toFixed(2)}</td>
        <td>{s.U.toFixed(3)}</td>
        <td>{Number.isNaN(s.y2) ? '—' : (s.y2 / corr).toFixed(3)}</td>
      </tr>
    )
  })

  return (
    <div className="my-6 rounded-lg border border-slate-700 bg-slate-900 p-3 text-sm text-slate-200">
      <canvas ref={canvasRef} width={W} height={H} className="h-auto w-full rounded" />
      <table className="mt-2 w-full font-mono text-xs">
        <thead>
          <tr className="text-slate-400">
            <th>ρ_l/ρ_g</th>
            <th>τ/τ_b</th>
            <th>x/d</th>
            <th>y/d</th>
            <th>y/(d√q)</th>
            <th>U</th>
            <th>y(x=2d)/corr</th>
          </tr>
        </thead>
        <tbody>{rows}</tbody>
      </table>
      <div className="mt-3 grid gap-3 sm:grid-cols-3">
        <label className="block">
          q: <b>{q}</b>
          <input type="range" min={2} max={80} step={1} value={q} onChange={(e) => setQ(+e.target.value)} className="w-full" />
        </label>
        <label className="block" style={{ color: COLORS[0] }}>
          ρ_l/ρ_g (A): <b>{rA}</b>
          <input type="range" min={10} max={1000} step={10} value={rA} onChange={(e) => setRA(+e.target.value)} className="w-full" />
        </label>
        <label className="block" style={{ color: COLORS[1] }}>
          ρ_l/ρ_g (B): <b>{rB}</b>
          <input type="range" min={10} max={1000} step={10} value={rB} onChange={(e) => setRB(+e.target.value)} className="w-full" />
        </label>
        <label className="block">
          C_D: <b>{cd.toFixed(2)}</b>
          <input type="range" min={0.8} max={3} step={0.01} value={cd} onChange={(e) => setCd(+e.target.value)} className="w-full" />
        </label>
        <label className="block">
          C_b (breakup time): <b>{cb.toFixed(2)}</b>
          <input type="range" min={1.5} max={5} step={0.01} value={cb} onChange={(e) => setCb(+e.target.value)} className="w-full" />
        </label>
        <div className="flex items-end gap-2">
          <button className="rounded bg-sky-700 px-3 py-1" onClick={() => setPlaying((p) => !p)}>
            {playing ? 'Pause' : 'Play'}
          </button>
          <button
            className="rounded bg-slate-700 px-3 py-1"
            onClick={() => {
              advance(PER_FRAME)
              setTick((t) => t + 1)
            }}
          >
            Step
          </button>
          <button className="rounded bg-slate-700 px-3 py-1" onClick={() => { setPlaying(false); reset() }}>
            Reset
          </button>
        </div>
      </div>
      <p className="mt-2 text-xs text-slate-400">
        RK4, {NSTEP} steps per run up to τ_b = C_b√(ρ_l/ρ_g). Linear-drag limit x_b/d = C_D C_b²/π = {((cd * cb * cb) / Math.PI).toFixed(2)}.
      </p>
    </div>
  )
}
