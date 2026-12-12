'use client'
import { useEffect, useRef, useState } from 'react'

const G = 1.4
const W = 720
const H = 440
const CASES = {
  RP1: { rho: 1, u: 0, p: 1, us: 1, tend: 0.4 },
  RP2: { rho: 1, u: 0, p: 1, us: -1, tend: 0.4 },
  RP3: { rho: 1, u: -1, p: 1, us: 3, tend: 0.2 },
} as const
type CaseName = keyof typeof CASES

function waveF(p: number, rho: number, pk: number) {
  const a = Math.sqrt((G * pk) / rho)
  if (p > pk) {
    const A = 2 / ((G + 1) * rho)
    const B = ((G - 1) / (G + 1)) * pk
    return (p - pk) * Math.sqrt(A / (p + B))
  }
  return ((2 * a) / (G - 1)) * (Math.pow(p / pk, (G - 1) / (2 * G)) - 1)
}
function exactPstar(rho: number, u: number, p: number, us: number) {
  let lo = 1e-10
  let hi = 1e4
  for (let i = 0; i < 120; i++) {
    const m = 0.5 * (lo + hi)
    if (u + waveF(m, rho, p) < us) lo = m
    else hi = m
  }
  return 0.5 * (lo + hi)
}
function exactP(x: number, t: number, c: (typeof CASES)[CaseName], ps: number) {
  const a = Math.sqrt((G * c.p) / c.rho)
  const xi = x / Math.max(t, 1e-9)
  if (xi < c.us) return NaN
  if (ps > c.p) {
    const S = c.u + a * Math.sqrt(((G + 1) / (2 * G)) * (ps / c.p) + (G - 1) / (2 * G))
    return xi < S ? ps : c.p
  }
  const rhos = c.rho * Math.pow(ps / c.p, 1 / G)
  const tail = c.us + Math.sqrt((G * ps) / rhos)
  const head = c.u + a
  if (xi >= head) return c.p
  if (xi <= tail) return ps
  const cc = (2 / (G + 1)) * (a - ((G - 1) / 2) * (c.u - xi))
  return c.p * Math.pow(cc / a, (2 * G) / (G - 1))
}

type Sim = { N: number; dx: number; Q: Float64Array[]; t: number; steps: number; hist: [number, number][] }

function makeSim(name: CaseName, N: number, eps: number): Sim {
  const c = CASES[name]
  const dx = 2 / N
  const Q = Array.from({ length: 5 }, () => new Float64Array(N))
  const E = c.p / ((G - 1) * c.rho) + 0.5 * c.u * c.u
  for (let i = 0; i < N; i++) {
    const x = -1 + (i + 0.5) * dx
    const al = x <= 0 ? eps : 1 - eps
    Q[0][i] = al
    Q[1][i] = al * c.rho
    Q[2][i] = al * c.rho * c.u
    Q[3][i] = al * c.rho * E
    Q[4][i] = c.us
  }
  return { N, dx, Q, t: 0, steps: 0, hist: [] }
}
const pres = (al: number, ar: number, aru: number, arE: number) => (G - 1) * (arE / al - (0.5 * aru * aru) / (ar * al))

const GP = [
  [0.5 - 0.5 * Math.sqrt(0.6), 5 / 18],
  [0.5, 8 / 18],
  [0.5 + 0.5 * Math.sqrt(0.6), 5 / 18],
]

// one first-order path-conservative Rusanov step (straight-line path, 3-pt Gauss)
function rbnStep(s: Sim, tend: number) {
  const { N, dx, Q } = s
  const p = new Float64Array(N)
  let smax = 0
  for (let i = 0; i < N; i++) {
    p[i] = pres(Q[0][i], Q[1][i], Q[2][i], Q[3][i])
    const u = Q[2][i] / Q[1][i]
    const a = Math.sqrt((G * p[i] * Q[0][i]) / Q[1][i])
    smax = Math.max(smax, Math.abs(u) + a, Math.abs(Q[4][i]))
  }
  let dt = (0.45 * dx) / smax
  if (s.t + dt > tend) dt = tend - s.t
  if (dt <= 0) return
  const M = N - 1
  const F = Array.from({ length: 5 }, () => new Float64Array(M))
  const D = Array.from({ length: 5 }, () => new Float64Array(M))
  for (let j = 0; j < M; j++) {
    const L = j
    const R = j + 1
    const uL = Q[2][L] / Q[1][L]
    const uR = Q[2][R] / Q[1][R]
    const aL = Math.sqrt((G * p[L] * Q[0][L]) / Q[1][L])
    const aR = Math.sqrt((G * p[R] * Q[0][R]) / Q[1][R])
    const sp = Math.max(Math.abs(uL) + aL, Math.abs(uR) + aR, Math.abs(Q[4][L]))
    const fL = [0, Q[2][L], Q[2][L] * uL + Q[0][L] * p[L], uL * (Q[3][L] + Q[0][L] * p[L]), 0]
    const fR = [0, Q[2][R], Q[2][R] * uR + Q[0][R] * p[R], uR * (Q[3][R] + Q[0][R] * p[R]), 0]
    for (let k = 0; k < 5; k++) F[k][j] = 0.5 * (fL[k] + fR[k]) - 0.5 * sp * (Q[k][R] - Q[k][L])
    const dal = Q[0][R] - Q[0][L]
    for (const [tau, w] of GP) {
      const g = (k: number) => Q[k][L] + tau * (Q[k][R] - Q[k][L])
      const pg = pres(g(0), g(1), g(2), g(3))
      const usg = g(4)
      D[0][j] += w * usg * dal
      D[2][j] += w * -pg * dal
      D[3][j] += w * -pg * usg * dal
    }
  }
  for (let i = 1; i < N - 1; i++) {
    for (let k = 0; k < 4; k++) {
      Q[k][i] -= (dt / dx) * (F[k][i] - F[k][i - 1] + 0.5 * (D[k][i] + D[k][i - 1]))
    }
  }
  s.t += dt
  s.steps++
}

function measure(s: Sim, us: number) {
  const xi = us * s.t
  const uw: number[] = []
  const pw: number[] = []
  for (let i = 0; i < s.N; i++) {
    const x = -1 + (i + 0.5) * s.dx
    if (x > xi + 0.05 && x < xi + 0.15) {
      uw.push(s.Q[2][i] / s.Q[1][i])
      pw.push(pres(s.Q[0][i], s.Q[1][i], s.Q[2][i], s.Q[3][i]))
    }
  }
  const med = (a: number[]) => {
    if (!a.length) return NaN
    const b = [...a].sort((x, y) => x - y)
    return b[Math.floor(b.length / 2)]
  }
  return { uw: med(uw), pw: med(pw) }
}

export function ReducedBnPistonFvRace() {
  const [name, setName] = useState<CaseName>('RP1')
  const [N, setN] = useState(200)
  const [logEps, setLogEps] = useState(-3)
  const [playing, setPlaying] = useState(false)
  const [info, setInfo] = useState({ t: 0, steps: 0, uw: NaN, pw: NaN })
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const simRef = useRef<Sim>(makeSim('RP1', 200, 1e-3))
  const playRef = useRef(false)
  const stepReq = useRef(0)
  playRef.current = playing

  const c = CASES[name]
  const ps = exactPstar(c.rho, c.u, c.p, c.us)

  const reset = () => {
    simRef.current = makeSim(name, N, Math.pow(10, logEps))
    setInfo({ t: 0, steps: 0, uw: NaN, pw: NaN })
  }
  useEffect(reset, [name, N, logEps])

  useEffect(() => {
    let raf = 0
    let frame = 0
    const loop = () => {
      const s = simRef.current
      const nsub = playRef.current ? Math.max(1, Math.round(s.N / 80)) : stepReq.current
      stepReq.current = 0
      for (let k = 0; k < nsub && s.t < c.tend - 1e-12; k++) {
        rbnStep(s, c.tend)
        if (s.steps % 4 === 0) {
          const m = measure(s, c.us)
          if (Number.isFinite(m.uw)) s.hist.push([s.t, m.uw])
        }
      }
      if (s.t >= c.tend - 1e-12 && playRef.current) setPlaying(false)
      const ctx = canvasRef.current?.getContext('2d')
      if (ctx) draw(ctx, s)
      if (++frame % 10 === 0) {
        const m = measure(s, c.us)
        setInfo({ t: s.t, steps: s.steps, uw: m.uw, pw: m.pw })
      }
      raf = requestAnimationFrame(loop)
    }
    const draw = (ctx: CanvasRenderingContext2D, s: Sim) => {
      ctx.fillStyle = '#0f172a'
      ctx.fillRect(0, 0, W, H)
      ctx.font = '12px monospace'
      // top panel: pressure profile + alpha
      const x0 = 50
      const x1 = W - 20
      const y0 = 20
      const y1 = 250
      const pmax = Math.max(ps, c.p) * 1.15
      const X = (x: number) => x0 + ((x + 1) / 2) * (x1 - x0)
      const Y = (p: number) => y1 - (p / pmax) * (y1 - y0)
      ctx.strokeStyle = '#475569'
      ctx.strokeRect(x0, y0, x1 - x0, y1 - y0)
      ctx.fillStyle = 'rgba(100,116,139,0.35)'
      ctx.beginPath()
      ctx.moveTo(X(-1), y1)
      for (let i = 0; i < s.N; i++) ctx.lineTo(X(-1 + (i + 0.5) * s.dx), y1 - (1 - s.Q[0][i]) * (y1 - y0))
      ctx.lineTo(X(1), y1)
      ctx.fill()
      ctx.strokeStyle = '#e2e8f0'
      ctx.setLineDash([5, 4])
      ctx.beginPath()
      let started = false
      for (let i = 0; i <= 400; i++) {
        const x = -1 + (2 * i) / 400
        const pe = exactP(x, s.t, c, ps)
        if (!Number.isFinite(pe)) continue
        if (!started) { ctx.moveTo(X(x), Y(pe)); started = true } else ctx.lineTo(X(x), Y(pe))
      }
      ctx.stroke()
      ctx.setLineDash([])
      ctx.strokeStyle = '#f87171'
      ctx.lineWidth = 2
      ctx.beginPath()
      for (let i = 0; i < s.N; i++) {
        const pp = pres(s.Q[0][i], s.Q[1][i], s.Q[2][i], s.Q[3][i])
        const x = X(-1 + (i + 0.5) * s.dx)
        if (i === 0) ctx.moveTo(x, Y(pp))
        else ctx.lineTo(x, Y(pp))
      }
      ctx.stroke()
      ctx.lineWidth = 1
      ctx.strokeStyle = '#fbbf24'
      ctx.beginPath()
      ctx.moveTo(X(c.us * s.t), y0)
      ctx.lineTo(X(c.us * s.t), y1)
      ctx.stroke()
      ctx.fillStyle = '#cbd5e1'
      ctx.fillText(`p(x)  red = FV, dashed = exact p* = ${ps.toFixed(4)}, gray = 1-α (solid)`, x0 + 6, y0 + 14)
      ctx.fillText('-1', X(-1) - 6, y1 + 14)
      ctx.fillText('0', X(0) - 4, y1 + 14)
      ctx.fillText('x = 1', X(1) - 34, y1 + 14)
      ctx.fillText(pmax.toFixed(1), 8, y0 + 10)
      // bottom panel: gas velocity at the wall vs time
      const by0 = 290
      const by1 = H - 25
      const umin = Math.min(c.us, c.u) - 0.6
      const umax = Math.max(c.us, c.u) + 0.6
      const T = (t: number) => x0 + (t / c.tend) * (x1 - x0)
      const U = (u: number) => by1 - ((u - umin) / (umax - umin)) * (by1 - by0)
      ctx.strokeStyle = '#475569'
      ctx.strokeRect(x0, by0, x1 - x0, by1 - by0)
      ctx.strokeStyle = '#fbbf24'
      ctx.setLineDash([5, 4])
      ctx.beginPath()
      ctx.moveTo(x0, U(c.us))
      ctx.lineTo(x1, U(c.us))
      ctx.stroke()
      ctx.setLineDash([])
      ctx.strokeStyle = '#38bdf8'
      ctx.lineWidth = 2
      ctx.beginPath()
      s.hist.forEach(([t, u], k) => (k === 0 ? ctx.moveTo(T(t), U(u)) : ctx.lineTo(T(t), U(u))))
      ctx.stroke()
      ctx.lineWidth = 1
      ctx.fillStyle = '#cbd5e1'
      ctx.fillText(`gas u next to wall (median of x_wall+0.05..0.15) vs t; dashed = u_s = ${c.us}`, x0 + 6, by0 + 14)
      ctx.fillText('t', x1 - 10, by1 + 16)
      ctx.fillText(c.tend.toFixed(1), x1 - 24, by1 + 16)
    }
    raf = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(raf)
  }, [name, N, logEps, c, ps])

  const err = (100 * (info.pw - ps)) / ps
  return (
    <div className="my-6 rounded-lg border border-slate-700 bg-slate-900 p-4 text-slate-200">
      <div className="mb-2 flex flex-wrap gap-2 text-sm">
        {(Object.keys(CASES) as CaseName[]).map((n) => (
          <button key={n} className={`rounded px-3 py-1 ${n === name ? 'bg-sky-700' : 'bg-slate-700'}`} onClick={() => setName(n)}>{n}</button>
        ))}
        <button className="rounded bg-emerald-700 px-3 py-1" onClick={() => setPlaying((p) => !p)}>{playing ? 'Pause' : 'Play'}</button>
        <button className="rounded bg-slate-700 px-3 py-1" onClick={() => { stepReq.current += 1 }}>Step</button>
        <button className="rounded bg-slate-700 px-3 py-1" onClick={() => { setPlaying(false); reset() }}>Reset</button>
      </div>
      <canvas ref={canvasRef} width={W} height={H} className="w-full max-w-full rounded" />
      <div className="mt-3 grid gap-3 text-sm sm:grid-cols-2">
        <label className="flex flex-col gap-1">cells N = {N}
          <input type="range" min={100} max={800} step={100} value={N} onChange={(e) => setN(+e.target.value)} />
        </label>
        <label className="flex flex-col gap-1">ε (α floor) = {Math.pow(10, logEps).toExponential(0)}
          <input type="range" min={-4} max={-1} step={0.5} value={logEps} onChange={(e) => setLogEps(+e.target.value)} />
        </label>
      </div>
      <div className="mt-3 grid grid-cols-2 gap-2 font-mono text-xs sm:grid-cols-3">
        <div>t = {info.t.toFixed(3)} / {c.tend}</div>
        <div>steps = {info.steps}</div>
        <div className="text-sky-300">u_gas@wall = {Number.isFinite(info.uw) ? info.uw.toFixed(4) : '—'} (u_s = {c.us})</div>
        <div className="text-red-300">p@wall = {Number.isFinite(info.pw) ? info.pw.toFixed(4) : '—'}</div>
        <div>p*_exact = {ps.toFixed(4)}</div>
        <div>err_p = {Number.isFinite(err) ? err.toFixed(2) : '—'} %</div>
      </div>
    </div>
  )
}
