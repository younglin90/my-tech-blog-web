'use client'
import { useEffect, useRef, useState } from 'react'

const W = 720
const H = 400
const TOL = 1e-10
type Bc = 'PP' | 'FF' | 'FP' | 'FX'
const CASES: Record<Bc, { label: string; exact: number; fixed: (n: number) => number[] }> = {
  PP: { label: 'pinned–pinned', exact: Math.PI ** 2, fixed: (n) => [0, 2 * n] },
  FF: { label: 'fixed–free', exact: Math.PI ** 2 / 4, fixed: () => [0, 1] },
  FP: { label: 'fixed–pinned', exact: 4.493409457909064 ** 2, fixed: (n) => [0, 1, 2 * n] },
  FX: { label: 'fixed–fixed', exact: 4 * Math.PI ** 2, fixed: (n) => [0, 1, 2 * n, 2 * n + 1] },
}
const KEYS: Bc[] = ['PP', 'FF', 'FP', 'FX']
const COLORS = ['#38bdf8', '#f472b6']

type Run = {
  bc: Bc
  n: number
  free: number[]
  K: number[][]
  G: number[][]
  lu: number[][]
  piv: number[]
  x: number[]
  p: number
  pOld: number
  it: number
  done: boolean
  hist: number[]
}

function assembleColumn(n: number) {
  const h = 1 / n
  const ke = [
    [12, 6 * h, -12, 6 * h],
    [6 * h, 4 * h * h, -6 * h, 2 * h * h],
    [-12, -6 * h, 12, -6 * h],
    [6 * h, 2 * h * h, -6 * h, 4 * h * h],
  ].map((r) => r.map((v) => v / h ** 3))
  const kg = [
    [36, 3 * h, -36, 3 * h],
    [3 * h, 4 * h * h, -3 * h, -h * h],
    [-36, -3 * h, 36, -3 * h],
    [3 * h, -h * h, -3 * h, 4 * h * h],
  ].map((r) => r.map((v) => v / (30 * h)))
  const m = 2 * n + 2
  const K = Array.from({ length: m }, () => new Array(m).fill(0))
  const G = Array.from({ length: m }, () => new Array(m).fill(0))
  for (let e = 0; e < n; e++)
    for (let a = 0; a < 4; a++)
      for (let b = 0; b < 4; b++) {
        K[2 * e + a][2 * e + b] += ke[a][b]
        G[2 * e + a][2 * e + b] += kg[a][b]
      }
  return { K, G }
}

function luFactor(A: number[][]) {
  const n = A.length
  const a = A.map((r) => r.slice())
  const piv = Array.from({ length: n }, (_, i) => i)
  for (let k = 0; k < n; k++) {
    let p = k
    for (let i = k + 1; i < n; i++) if (Math.abs(a[i][k]) > Math.abs(a[p][k])) p = i
    ;[a[k], a[p]] = [a[p], a[k]]
    ;[piv[k], piv[p]] = [piv[p], piv[k]]
    for (let i = k + 1; i < n; i++) {
      a[i][k] /= a[k][k]
      for (let j = k + 1; j < n; j++) a[i][j] -= a[i][k] * a[k][j]
    }
  }
  return { lu: a, piv }
}

function luSolve(lu: number[][], piv: number[], b: number[]) {
  const n = b.length
  const y = piv.map((i) => b[i])
  for (let i = 0; i < n; i++) for (let j = 0; j < i; j++) y[i] -= lu[i][j] * y[j]
  for (let i = n - 1; i >= 0; i--) {
    for (let j = i + 1; j < n; j++) y[i] -= lu[i][j] * y[j]
    y[i] /= lu[i][i]
  }
  return y
}

const matvec = (A: number[][], x: number[]) => A.map((r) => r.reduce((s, v, j) => s + v * x[j], 0))
const dot = (a: number[], b: number[]) => a.reduce((s, v, i) => s + v * b[i], 0)

function makeRun(bc: Bc, n: number): Run {
  const { K: Kf, G: Gf } = assembleColumn(n)
  const fx = CASES[bc].fixed(n)
  const free = Array.from({ length: 2 * n + 2 }, (_, i) => i).filter((i) => !fx.includes(i))
  const K = free.map((i) => free.map((j) => Kf[i][j]))
  const G = free.map((i) => free.map((j) => Gf[i][j]))
  const { lu, piv } = luFactor(K)
  return { bc, n, free, K, G, lu, piv, x: free.map(() => 1), p: NaN, pOld: Infinity, it: 0, done: free.length === 0, hist: [] }
}

// one inverse-iteration step: K x_new = G x, Rayleigh quotient p = x'Kx / x'Gx
function stepRun(r: Run) {
  if (r.done || r.it >= 500) return
  let x = luSolve(r.lu, r.piv, matvec(r.G, r.x))
  const m = Math.max(...x.map(Math.abs))
  x = x.map((v) => v / m)
  const p = dot(x, matvec(r.K, x)) / dot(x, matvec(r.G, x))
  r.it++
  r.x = x
  const ch = Math.abs(p - r.pOld) / p
  r.hist.push(Number.isFinite(ch) ? ch : 1)
  if (ch < TOL) r.done = true
  r.pOld = p
  r.p = p
}

export function ColumnBucklingInverseIterationRace() {
  const [bcA, setBcA] = useState<Bc>('PP')
  const [bcB, setBcB] = useState<Bc>('FX')
  const [n, setN] = useState(4)
  const [playing, setPlaying] = useState(false)
  const [, setTick] = useState(0)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const runs = useRef<Run[]>([])
  const playRef = useRef(playing)
  playRef.current = playing

  const reset = () => {
    runs.current = [makeRun(bcA, n), makeRun(bcB, n)]
    setTick((t) => t + 1)
  }
  useEffect(reset, [bcA, bcB, n]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    let raf = 0
    let frame = 0
    const draw = () => {
      frame++
      if (playRef.current && frame % 12 === 0) {
        runs.current.forEach(stepRun)
        if (runs.current.every((r) => r.done)) setPlaying(false)
        setTick((t) => t + 1)
      }
      const ctx = canvasRef.current?.getContext('2d')
      if (ctx) render(ctx, runs.current)
      raf = requestAnimationFrame(draw)
    }
    raf = requestAnimationFrame(draw)
    return () => cancelAnimationFrame(raf)
  }, [])

  const step = () => {
    runs.current.forEach(stepRun)
    setTick((t) => t + 1)
  }

  const sel = (v: Bc, set: (b: Bc) => void, color: string) => (
    <select value={v} onChange={(e) => set(e.target.value as Bc)} className="rounded bg-slate-800 px-2 py-1" style={{ borderLeft: `4px solid ${color}` }}>
      {KEYS.map((k) => (
        <option key={k} value={k}>
          {CASES[k].label}
        </option>
      ))}
    </select>
  )

  return (
    <div className="my-6 rounded-lg border border-slate-700 bg-slate-900 p-3 text-sm text-slate-200">
      <canvas ref={canvasRef} width={W} height={H} className="w-full rounded" />
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <span>A</span>
        {sel(bcA, setBcA, COLORS[0])}
        <span>B</span>
        {sel(bcB, setBcB, COLORS[1])}
        <label className="flex items-center gap-2">
          elements n
          <input type="range" min={1} max={16} step={1} value={n} onChange={(e) => setN(+e.target.value)} />
          <span className="w-6 font-mono">{n}</span>
        </label>
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        <button onClick={() => setPlaying((p) => !p)} className="rounded bg-sky-600 px-3 py-1">
          {playing ? 'Pause' : 'Play'}
        </button>
        <button onClick={step} className="rounded bg-slate-700 px-3 py-1">
          Step
        </button>
        <button
          onClick={() => {
            setPlaying(false)
            reset()
          }}
          className="rounded bg-slate-700 px-3 py-1"
        >
          Reset
        </button>
      </div>
    </div>
  )
}

function render(ctx: CanvasRenderingContext2D, runs: Run[]) {
  ctx.fillStyle = '#0b1220'
  ctx.fillRect(0, 0, W, H)
  ctx.font = '12px sans-serif'
  // ---- left: mode shapes (Hermite-interpolated, column drawn horizontally) ----
  const mx = 30
  const mw = 310
  runs.forEach((r, k) => {
    const y0 = 90 + k * 150
    ctx.strokeStyle = '#334155'
    ctx.beginPath()
    ctx.moveTo(mx, y0)
    ctx.lineTo(mx + mw, y0)
    ctx.stroke()
    const full = new Array(2 * r.n + 2).fill(0)
    r.free.forEach((g, i) => (full[g] = r.x[i]))
    let vmax = 0
    for (let i = 0; i <= r.n; i++) vmax = Math.max(vmax, Math.abs(full[2 * i]))
    const sgn = full.reduce((s, v, i) => (i % 2 === 0 && Math.abs(v) === vmax ? Math.sign(v) : s), 1) || 1
    const sc = vmax > 0 ? (55 / vmax) * sgn : 0
    const h = 1 / r.n
    ctx.strokeStyle = COLORS[k]
    ctx.lineWidth = 3
    ctx.beginPath()
    for (let e = 0; e < r.n; e++) {
      const [v1, t1, v2, t2] = full.slice(2 * e, 2 * e + 4)
      for (let s = 0; s <= 20; s++) {
        const xi = s / 20
        const N1 = 1 - 3 * xi * xi + 2 * xi ** 3
        const N2 = h * (xi - 2 * xi * xi + xi ** 3)
        const N3 = 3 * xi * xi - 2 * xi ** 3
        const N4 = h * (-xi * xi + xi ** 3)
        const v = N1 * v1 + N2 * t1 + N3 * v2 + N4 * t2
        const px = mx + (e + xi) * h * mw
        const py = y0 - v * sc
        if (e === 0 && s === 0) ctx.moveTo(px, py)
        else ctx.lineTo(px, py)
      }
    }
    ctx.stroke()
    ctx.fillStyle = '#e2e8f0'
    for (let i = 0; i <= r.n; i++) {
      ctx.beginPath()
      ctx.arc(mx + i * h * mw, y0 - full[2 * i] * sc, 3, 0, 2 * Math.PI)
      ctx.fill()
    }
    const ex = CASES[r.bc].exact
    const err = (r.p - ex) / ex
    ctx.fillStyle = COLORS[k]
    ctx.font = '12px monospace'
    ctx.fillText(`${'AB'[k]} ${CASES[r.bc].label}  n=${r.n}  iter=${r.it}${r.done ? ' ✓' : ''}`, mx, y0 - 66)
    ctx.fillStyle = '#e2e8f0'
    const pTxt = Number.isFinite(r.p) ? r.p.toFixed(6) : '—'
    const kTxt = Number.isFinite(r.p) ? (Math.PI / Math.sqrt(r.p)).toFixed(4) : '—'
    const eTxt = Number.isFinite(err) ? err.toExponential(2) : '—'
    ctx.fillText(`PL²/EI=${pTxt}  K=${kTxt}  err=${eTxt}`, mx, y0 + 72)
  })
  // ---- right: convergence history ----
  const gx = 410
  const gy = 30
  const gw = 280
  const gh = 300
  const imax = 20
  const lo = -12
  const X = (i: number) => gx + (i / imax) * gw
  const Y = (l: number) => gy + ((0 - Math.max(l, lo)) / (0 - lo)) * gh
  ctx.strokeStyle = '#334155'
  ctx.lineWidth = 1
  ctx.strokeRect(gx, gy, gw, gh)
  ctx.font = '12px sans-serif'
  ctx.fillStyle = '#94a3b8'
  for (let l = 0; l >= lo; l -= 2) ctx.fillText(`1e${l}`, gx - 38, Y(l) + 4)
  for (let i = 0; i <= imax; i += 5) ctx.fillText(String(i), X(i) - 4, gy + gh + 14)
  ctx.fillText('iteration', gx + gw / 2 - 25, gy + gh + 30)
  ctx.fillText('|p_k − p_(k−1)| / p_k', gx + 6, gy - 8)
  ctx.setLineDash([4, 4])
  ctx.strokeStyle = '#ef4444'
  ctx.beginPath()
  ctx.moveTo(gx, Y(-10))
  ctx.lineTo(gx + gw, Y(-10))
  ctx.stroke()
  ctx.setLineDash([])
  ctx.fillStyle = '#ef4444'
  ctx.fillText('tol 1e-10', gx + gw - 60, Y(-10) - 4)
  runs.forEach((r, k) => {
    ctx.strokeStyle = COLORS[k]
    ctx.fillStyle = COLORS[k]
    ctx.lineWidth = 2
    ctx.beginPath()
    r.hist.forEach((c, i) => {
      const l = Math.log10(Math.max(c, 1e-16))
      if (i === 0) ctx.moveTo(X(i + 1), Y(l))
      else ctx.lineTo(X(i + 1), Y(l))
    })
    ctx.stroke()
    r.hist.forEach((c, i) => {
      ctx.beginPath()
      ctx.arc(X(i + 1), Y(Math.log10(Math.max(c, 1e-16))), 3, 0, 2 * Math.PI)
      ctx.fill()
    })
  })
}
