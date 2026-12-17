'use client'
import { useEffect, useRef, useState } from 'react'

const W = 720
const H = 460
type ModeKey = 'copy-loop' | 'alias-loop' | 'alias-array'
const MODES: { key: ModeKey; col: string; label: string }[] = [
  { key: 'copy-loop', col: '#38bdf8', label: 'sweep(u_old, u) loop' },
  { key: 'alias-loop', col: '#f472b6', label: 'sweep(u, u) loop' },
  { key: 'alias-array', col: '#fbbf24', label: 'sweep(u, u) array stmt' },
]

type Run = { u: Float64Array; it: number; hist: number[]; done: number; err: number }

function residNorm(u: Float64Array, f: Float64Array, h: number) {
  let s = 0
  const n = u.length - 2
  for (let i = 1; i <= n; i++) {
    const r = f[i] - (2 * u[i] - u[i - 1] - u[i + 1]) / (h * h)
    s += r * r
  }
  return Math.sqrt(s / n)
}

// same three sweeps as the Python code
function sweep(mode: ModeKey, u: Float64Array, f: Float64Array, h: number, tmp: Float64Array) {
  const m = u.length
  if (mode === 'copy-loop') {
    tmp.set(u) // u_old = u.copy()
    for (let i = 1; i < m - 1; i++) u[i] = 0.5 * (tmp[i - 1] + tmp[i + 1] + h * h * f[i])
  } else if (mode === 'alias-loop') {
    for (let i = 1; i < m - 1; i++) u[i] = 0.5 * (u[i - 1] + u[i + 1] + h * h * f[i])
  } else {
    // array assignment: whole RHS evaluated into a temporary first
    for (let i = 1; i < m - 1; i++) tmp[i] = 0.5 * (u[i - 1] + u[i + 1] + h * h * f[i])
    for (let i = 1; i < m - 1; i++) u[i] = tmp[i]
  }
}

export function AliasJacobiPoissonRace() {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [n, setN] = useState(32)
  const [tolExp, setTolExp] = useState(6)
  const [perFrame, setPerFrame] = useState(40)
  const [playing, setPlaying] = useState(false)
  const [read, setRead] = useState<{ it: number; done: number[]; err: number[]; res: number[] }>({ it: 0, done: [0, 0, 0], err: [0, 0, 0], res: [1, 1, 1] })
  const sim = useRef<{ runs: Run[]; f: Float64Array; x: Float64Array; h: number; r0: number; tol: number; tmp: Float64Array; it: number }>(null as never)

  const reset = () => {
    const h = 1 / (n + 1)
    const x = new Float64Array(n + 2), f = new Float64Array(n + 2)
    for (let i = 0; i < n + 2; i++) { x[i] = i * h; f[i] = Math.PI ** 2 * Math.sin(Math.PI * x[i]) }
    const u0 = new Float64Array(n + 2)
    const r0 = residNorm(u0, f, h)
    sim.current = {
      runs: MODES.map(() => ({ u: new Float64Array(n + 2), it: 0, hist: [1], done: 0, err: 0 })),
      f, x, h, r0, tol: 10 ** -tolExp, tmp: new Float64Array(n + 2), it: 0,
    }
  }
  if (!sim.current) reset()

  const advance = (k: number) => {
    const s = sim.current
    for (let j = 0; j < k; j++) {
      if (s.runs.every((r) => r.done)) return
      s.it++
      s.runs.forEach((r, m) => {
        if (r.done) return
        sweep(MODES[m].key, r.u, s.f, s.h, s.tmp)
        r.it++
        const rel = residNorm(r.u, s.f, s.h) / s.r0
        if (r.it % 4 === 0 || rel < s.tol) r.hist.push(rel)
        if (rel < s.tol) {
          r.done = r.it
          let e = 0
          for (let i = 0; i < r.u.length; i++) e = Math.max(e, Math.abs(r.u[i] - Math.sin(Math.PI * s.x[i])))
          r.err = e
        }
      })
    }
  }

  const draw = () => {
    const c = canvasRef.current
    if (!c) return
    const g = c.getContext('2d')!
    const s = sim.current
    g.fillStyle = '#0f172a'; g.fillRect(0, 0, W, H)
    g.font = '12px monospace'
    // top: solution
    const L = 60, R = W - 20, T1 = 20, B1 = 190
    g.strokeStyle = '#475569'; g.strokeRect(L, T1, R - L, B1 - T1)
    g.fillStyle = '#cbd5e1'; g.fillText('u(x)', 10, T1 + 12); g.fillText('x', R - 10, B1 + 14)
    g.fillText('1', L - 14, T1 + 10); g.fillText('0', L - 14, B1)
    const px = (x: number) => L + x * (R - L), py = (v: number) => B1 - v * (B1 - T1) / 1.1
    g.setLineDash([4, 4]); g.strokeStyle = '#94a3b8'; g.beginPath()
    for (let i = 0; i <= 100; i++) { const x = i / 100; i ? g.lineTo(px(x), py(Math.sin(Math.PI * x))) : g.moveTo(px(x), py(0)) }
    g.stroke(); g.setLineDash([])
    s.runs.forEach((r, m) => {
      g.strokeStyle = MODES[m].col; g.lineWidth = m === 2 ? 1.5 : 2.5; g.beginPath()
      for (let i = 0; i < r.u.length; i++) { const X = px(s.x[i]), Y = py(r.u[i]); i ? g.lineTo(X, Y) : g.moveTo(X, Y) }
      g.stroke()
    })
    g.lineWidth = 1
    g.fillStyle = '#94a3b8'; g.fillText('dashed: exact sin(pi x)', L + 8, T1 + 14)
    // bottom: residual history
    const T2 = 230, B2 = H - 40
    g.strokeStyle = '#475569'; g.strokeRect(L, T2, R - L, B2 - T2)
    const maxIt = Math.max(100, ...s.runs.map((r) => r.it)) * 1.05
    const lmin = -tolExp - 1
    const qy = (rel: number) => T2 + (-Math.log10(Math.max(rel, 1e-30)) / -lmin) * (B2 - T2)
    for (let e = 0; e >= lmin; e--) { g.fillStyle = '#64748b'; g.fillText(`1e${e}`, 14, qy(10 ** e) + 4) }
    g.strokeStyle = '#ef4444'; g.setLineDash([3, 3]); g.beginPath(); g.moveTo(L, qy(s.tol)); g.lineTo(R, qy(s.tol)); g.stroke(); g.setLineDash([])
    g.fillStyle = '#ef4444'; g.fillText(`tol 1e-${tolExp}`, R - 70, qy(s.tol) - 4)
    s.runs.forEach((r, m) => {
      g.strokeStyle = MODES[m].col; g.lineWidth = m === 2 ? 1.5 : 2.5; g.beginPath()
      r.hist.forEach((v, k) => {
        const itk = k === r.hist.length - 1 ? r.it : k * 4
        const X = L + (itk / maxIt) * (R - L), Y = qy(v)
        k ? g.lineTo(X, Y) : g.moveTo(X, Y)
      })
      g.stroke()
      g.fillStyle = MODES[m].col; g.fillText(MODES[m].label, L + 8, T2 + 16 + 15 * m)
    })
    g.lineWidth = 1
    g.fillStyle = '#cbd5e1'; g.fillText('iteration', R - 70, B2 + 16); g.fillText(`0 … ${Math.round(maxIt)}`, L, B2 + 16)
    g.fillText('||r||/||r0||', 4, T2 - 8)
  }

  const snapshot = () => {
    const s = sim.current
    setRead({ it: s.it, done: s.runs.map((r) => r.done), err: s.runs.map((r) => r.err), res: s.runs.map((r) => r.hist[r.hist.length - 1]) })
  }

  useEffect(() => { reset(); draw(); snapshot() // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [n, tolExp])

  useEffect(() => {
    if (!playing) return
    let raf = 0, frame = 0
    const loop = () => {
      advance(perFrame); draw()
      if (++frame % 10 === 0) snapshot()
      if (sim.current.runs.every((r) => r.done)) { snapshot(); setPlaying(false); return }
      raf = requestAnimationFrame(loop)
    }
    raf = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(raf)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playing, perFrame])

  const h = 1 / (n + 1), rho = Math.cos(Math.PI * h)
  const theoryJ = Math.log(10 ** -tolExp) / Math.log(rho)
  const ratio = read.done[0] && read.done[1] ? (read.done[0] / read.done[1]).toFixed(3) : '—'

  return (
    <div className="my-6 rounded-lg border border-slate-700 bg-slate-900 p-3 text-sm text-slate-200">
      <canvas ref={canvasRef} width={W} height={H} className="w-full rounded" />
      <div className="mt-3 grid gap-2 sm:grid-cols-3">
        <label className="flex items-center gap-2">n
          <input type="range" min={8} max={96} step={8} value={n} onChange={(e) => { setPlaying(false); setN(+e.target.value) }} className="flex-1" />
          <span className="w-8 font-mono">{n}</span></label>
        <label className="flex items-center gap-2">tol 1e-
          <input type="range" min={2} max={10} step={1} value={tolExp} onChange={(e) => { setPlaying(false); setTolExp(+e.target.value) }} className="flex-1" />
          <span className="w-6 font-mono">{tolExp}</span></label>
        <label className="flex items-center gap-2">sweeps/frame
          <input type="range" min={1} max={200} step={1} value={perFrame} onChange={(e) => setPerFrame(+e.target.value)} className="flex-1" />
          <span className="w-10 font-mono">{perFrame}</span></label>
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        <button onClick={() => setPlaying((v) => !v)} className="rounded bg-sky-600 px-3 py-1">{playing ? 'Pause' : 'Play'}</button>
        <button onClick={() => { setPlaying(false); advance(1); draw(); snapshot() }} className="rounded bg-slate-700 px-3 py-1">Step (1 sweep)</button>
        <button onClick={() => { setPlaying(false); reset(); draw(); snapshot() }} className="rounded bg-slate-700 px-3 py-1">Reset</button>
      </div>
      <div className="mt-3 grid gap-x-4 font-mono text-xs sm:grid-cols-3">
        {MODES.map((m, k) => (
          <span key={m.key} style={{ color: m.col }}>
            {m.key}: {read.done[k] ? `iters ${read.done[k]}, err ${read.err[k].toExponential(2)}` : `res ${read.res[k].toExponential(1)}`}
          </span>
        ))}
        <span>sweep count = {read.it}</span>
        <span>Jacobi theory ln(tol)/ln cos(pi h) = {theoryJ.toFixed(0)}</span>
        <span>copy / alias-loop ratio = {ratio}</span>
      </div>
    </div>
  )
}
