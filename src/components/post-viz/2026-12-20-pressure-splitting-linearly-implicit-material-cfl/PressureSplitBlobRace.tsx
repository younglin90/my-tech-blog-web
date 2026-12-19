'use client'
import { useEffect, useRef, useState } from 'react'

const W = 720
const H = 460
const G = 1.4
const N = 100
const LAPS = 3

type Run = { rho: Float64Array; m: Float64Array; E: Float64Array; t: number; steps: number; dt: number; hist: [number, number][]; dead: boolean; ac0: number }
const RUNS = [
  { key: 'exp', col: '#38bdf8', label: 'explicit LLF, acoustic CFL 0.9' },
  { key: 'ms', col: '#f472b6', label: 'P-split, E* with h·m* (eq.11)' },
  { key: 'mn', col: '#fbbf24', label: 'P-split, E* with h·m^n' },
] as const

const roll = (a: Float64Array, s: number) => { const n = a.length, o = new Float64Array(n); for (let i = 0; i < n; i++) o[i] = a[(i + s + n) % n]; return o }

function initState(mach: number) {
  const rho = new Float64Array(N), m = new Float64Array(N), E = new Float64Array(N)
  const p0 = 1 / G
  for (let i = 0; i < N; i++) {
    const x = (i + 0.5) / N
    let r = 1 + 0.2 * Math.exp(-(((x - 0.5) / 0.08) ** 2))
    const pa = 1e-3 * Math.exp(-(((x - 0.25) / 0.05) ** 2))
    const c = Math.sqrt((G * p0) / r)
    const u = mach + pa / (r * c)
    r += pa / (c * c)
    rho[i] = r; m[i] = r * u; E[i] = (p0 + pa) / (G - 1) + 0.5 * r * u * u
  }
  return { rho, m, E }
}

// (F_{i+1/2}-F_{i-1/2})/dx, local Lax-Friedrichs, a[i] lives at i+1/2
function llfDiv(q: Float64Array, f: Float64Array, a: Float64Array, dx: number, out: Float64Array) {
  const fr = new Float64Array(N)
  for (let i = 0; i < N; i++) { const j = (i + 1) % N; fr[i] = 0.5 * (f[i] + f[j]) - 0.5 * a[i] * (q[j] - q[i]) }
  for (let i = 0; i < N; i++) out[i] = (fr[i] - fr[(i - 1 + N) % N]) / dx
  return out
}

function pressure(r: Run, i: number) { return (G - 1) * (r.E[i] - (0.5 * r.m[i] * r.m[i]) / r.rho[i]) }

function stepExplicit(r: Run, dt: number, dx: number) {
  const u = new Float64Array(N), p = new Float64Array(N), s = new Float64Array(N)
  for (let i = 0; i < N; i++) { u[i] = r.m[i] / r.rho[i]; p[i] = pressure(r, i); s[i] = Math.abs(u[i]) + Math.sqrt((G * p[i]) / r.rho[i]) }
  const a = new Float64Array(N), fm = new Float64Array(N), fE = new Float64Array(N), d = new Float64Array(N)
  for (let i = 0; i < N; i++) { a[i] = Math.max(s[i], s[(i + 1) % N]); fm[i] = r.m[i] * u[i] + p[i]; fE[i] = (r.E[i] + p[i]) * u[i] }
  const dr = llfDiv(r.rho, r.m, a, dx, new Float64Array(N))
  const dm = llfDiv(r.m, fm, a, dx, new Float64Array(N))
  llfDiv(r.E, fE, a, dx, d)
  for (let i = 0; i < N; i++) { r.rho[i] -= dt * dr[i]; r.m[i] -= dt * dm[i]; r.E[i] -= dt * d[i] }
}

// periodic tridiagonal: lo[i] x[i-1] + di[i] x[i] + up[i] x[i+1] = b[i]  (Sherman-Morrison)
function thomas(lo: Float64Array, di: Float64Array, up: Float64Array, b: Float64Array) {
  const n = b.length, cp = new Float64Array(n), x = new Float64Array(n)
  cp[0] = up[0] / di[0]; x[0] = b[0] / di[0]
  for (let i = 1; i < n; i++) { const den = di[i] - lo[i] * cp[i - 1]; cp[i] = up[i] / den; x[i] = (b[i] - lo[i] * x[i - 1]) / den }
  for (let i = n - 2; i >= 0; i--) x[i] -= cp[i] * x[i + 1]
  return x
}
function solveCyclic(lo: Float64Array, di: Float64Array, up: Float64Array, b: Float64Array) {
  const n = b.length, alpha = up[n - 1], beta = lo[0], gam = -di[0]
  const d2 = di.slice(); d2[0] = di[0] - gam; d2[n - 1] = di[n - 1] - (alpha * beta) / gam
  const l2 = lo.slice(); l2[0] = 0
  const u2 = up.slice(); u2[n - 1] = 0
  const x = thomas(l2, d2, u2, b)
  const uu = new Float64Array(n); uu[0] = gam; uu[n - 1] = alpha
  const z = thomas(l2, d2, u2, uu)
  const fact = (x[0] + (beta * x[n - 1]) / gam) / (1 + z[0] + (beta * z[n - 1]) / gam)
  for (let i = 0; i < n; i++) x[i] -= fact * z[i]
  return x
}

function stepPsplit(r: Run, dt: number, dx: number, useMstar: boolean) {
  const u = new Float64Array(N), h = new Float64Array(N), au = new Float64Array(N), mu = new Float64Array(N)
  for (let i = 0; i < N; i++) { u[i] = r.m[i] / r.rho[i]; const p = pressure(r, i); h[i] = (r.E[i] + p) / r.rho[i]; au[i] = Math.abs(u[i]); mu[i] = r.m[i] * u[i] }
  const a = new Float64Array(N)
  for (let i = 0; i < N; i++) a[i] = Math.max(au[i], au[(i + 1) % N]) // material speed only
  const dr = llfDiv(r.rho, r.m, a, dx, new Float64Array(N))
  const dm = llfDiv(r.m, mu, a, dx, new Float64Array(N))
  const ms = new Float64Array(N)
  for (let i = 0; i < N; i++) ms[i] = r.m[i] - 0.5 * (3 - G) * dt * dm[i]
  const fE = new Float64Array(N)
  for (let i = 0; i < N; i++) fE[i] = h[i] * (useMstar ? ms[i] : r.m[i])
  const dE = llfDiv(r.E, fE, a, dx, new Float64Array(N))
  const Es = new Float64Array(N)
  for (let i = 0; i < N; i++) Es[i] = r.E[i] - dt * dE[i]
  const k = ((G - 1) * dt * dt) / (dx * dx)
  const lo = new Float64Array(N), di = new Float64Array(N), up = new Float64Array(N)
  for (let i = 0; i < N; i++) {
    const hp = 0.5 * (h[i] + h[(i + 1) % N]), hm = 0.5 * (h[i] + h[(i - 1 + N) % N])
    di[i] = 1 + k * (hp + hm); up[i] = -k * hp; lo[i] = -k * hm
  }
  const E1 = solveCyclic(lo, di, up, Es)
  const Ep = roll(E1, 1), Em = roll(E1, -1)
  for (let i = 0; i < N; i++) {
    r.rho[i] -= dt * dr[i]
    r.m[i] = ms[i] - ((G - 1) * dt * (Ep[i] - Em[i])) / (2 * dx)
    r.E[i] = E1[i]
  }
}

function acAmp(r: Run) {
  let mean = 0; const p = new Float64Array(N)
  for (let i = 0; i < N; i++) { p[i] = pressure(r, i); mean += p[i] / N }
  let mx = 0; for (let i = 0; i < N; i++) mx = Math.max(mx, Math.abs(p[i] - mean))
  return mx
}
const peak = (r: Run) => { let mx = -Infinity; for (let i = 0; i < N; i++) mx = Math.max(mx, r.rho[i]); return (mx - 1) / 0.2 }

export function PressureSplitBlobRace() {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [mach, setMach] = useState(0.01)
  const [nu, setNu] = useState(0.3)
  const [perFrame, setPerFrame] = useState(2)
  const [playing, setPlaying] = useState(false)
  const [read, setRead] = useState<{ lap: number; v: { steps: number; pk: number; ac: number; dead: boolean }[] }>({ lap: 0, v: [] })
  const sim = useRef<{ runs: Run[]; tLap: number; dtp: number }>(null as never)

  const reset = () => {
    const dx = 1 / N, tLap = 1 / mach
    const mk = (cfl: number, speed: number): Run => {
      const s = initState(mach)
      const n = Math.ceil(tLap / ((cfl * dx) / speed))
      const r: Run = { ...s, t: 0, steps: 0, dt: tLap / n, hist: [[0, 1]], dead: false, ac0: 0 }
      r.ac0 = acAmp(r)
      return r
    }
    const runs = [mk(0.9, mach + 1), mk(nu, mach), mk(nu, mach)]
    sim.current = { runs, tLap, dtp: runs[1].dt }
  }
  if (!sim.current) reset()
  useEffect(() => { reset(); setPlaying(false) }, [mach, nu]) // eslint-disable-line react-hooks/exhaustive-deps

  const advance = (nsteps: number) => {
    const s = sim.current, dx = 1 / N
    for (let q = 0; q < nsteps; q++) {
      const tTarget = Math.min(s.runs[1].t + s.dtp, LAPS * s.tLap)
      s.runs.forEach((r, j) => {
        while (!r.dead && r.t < tTarget - 1e-9) {
          if (j === 0) stepExplicit(r, r.dt, dx); else stepPsplit(r, r.dt, dx, j === 1)
          r.t += r.dt; r.steps++
          const pk = peak(r)
          if (!Number.isFinite(pk) || pk > 9) { r.dead = true; break }
          if (r.steps % 4 === 0) r.hist.push([r.t / s.tLap, pk])
        }
        if (j > 0 && r.dead) r.t = tTarget
      })
    }
  }

  useEffect(() => {
    let raf = 0, frame = 0
    const draw = () => {
      const s = sim.current
      if (playing) advance(perFrame)
      const c = canvasRef.current, g = c?.getContext('2d')
      if (g) {
        g.fillStyle = '#0b1020'; g.fillRect(0, 0, W, H)
        const L = 50, R = W - 20
        // top: density profiles
        const T0 = 20, T1 = 220
        const ymin = 0.85, ymax = 1.35
        const Y = (v: number) => T1 - ((Math.min(Math.max(v, ymin), ymax) - ymin) / (ymax - ymin)) * (T1 - T0)
        const X = (i: number) => L + ((i + 0.5) / N) * (R - L)
        g.strokeStyle = '#334155'; g.strokeRect(L, T0, R - L, T1 - T0)
        g.fillStyle = '#94a3b8'; g.font = '11px sans-serif'
        for (const v of [0.9, 1, 1.1, 1.2, 1.3]) g.fillText(v.toFixed(1), 18, Y(v) + 4)
        g.fillText('ρ(x)', L + 4, T0 + 12)
        // exact: blob translated by M t (periodic)
        const tt = s.runs[1].t
        g.setLineDash([4, 4]); g.strokeStyle = '#e2e8f0'; g.beginPath()
        for (let i = 0; i < N; i++) {
          const x = (i + 0.5) / N; let d = x - 0.5 - mach * tt; d -= Math.round(d)
          const v = 1 + 0.2 * Math.exp(-((d / 0.08) ** 2))
          if (i === 0) g.moveTo(X(i), Y(v)); else g.lineTo(X(i), Y(v))
        }
        g.stroke(); g.setLineDash([])
        s.runs.forEach((r, j) => {
          if (r.dead) return
          g.strokeStyle = RUNS[j].col; g.lineWidth = 2; g.beginPath()
          for (let i = 0; i < N; i++) { if (i === 0) g.moveTo(X(i), Y(r.rho[i])); else g.lineTo(X(i), Y(r.rho[i])) }
          g.stroke()
        })
        g.lineWidth = 1
        // bottom: peak kept vs lap
        const B0 = 260, B1 = H - 30
        const pmax = 2.2
        const PY = (v: number) => B1 - (Math.min(v, pmax) / pmax) * (B1 - B0)
        const PX = (lap: number) => L + (lap / LAPS) * (R - L)
        g.strokeStyle = '#334155'; g.strokeRect(L, B0, R - L, B1 - B0)
        g.strokeStyle = '#475569'; g.beginPath(); g.moveTo(L, PY(1)); g.lineTo(R, PY(1)); g.stroke()
        g.fillStyle = '#94a3b8'
        for (const v of [0, 0.5, 1, 1.5, 2]) g.fillText(v.toFixed(1), 22, PY(v) + 4)
        for (let k = 0; k <= LAPS; k++) g.fillText(`lap ${k}`, PX(k) - 14, B1 + 14)
        g.fillText('blob peak kept  (ρmax−1)/0.2   — above 1 = anti-diffusion', L + 4, B0 + 12)
        s.runs.forEach((r, j) => {
          g.strokeStyle = RUNS[j].col; g.lineWidth = 2; g.beginPath()
          r.hist.forEach(([lap, v], q) => { if (q === 0) g.moveTo(PX(lap), PY(v)); else g.lineTo(PX(lap), PY(v)) })
          g.stroke()
          if (r.dead) { g.fillStyle = RUNS[j].col; g.fillText('blow-up', PX(r.t / s.tLap) + 4, B0 + 26 + 12 * j) }
        })
        g.lineWidth = 1
        RUNS.forEach((m, j) => { g.fillStyle = m.col; g.fillRect(R - 230, T0 + 8 + 14 * j, 10, 3); g.fillStyle = '#cbd5e1'; g.fillText(m.label, R - 215, T0 + 12 + 14 * j) })
        g.fillStyle = '#e2e8f0'; g.fillText('-- exact (translated blob)', R - 215, T0 + 54)
      }
      frame++
      if (frame % 12 === 0) setRead({ lap: s.runs[1].t / s.tLap, v: s.runs.map(r => ({ steps: r.steps, pk: peak(r), ac: acAmp(r) / r.ac0, dead: r.dead })) })
      raf = requestAnimationFrame(draw)
    }
    raf = requestAnimationFrame(draw)
    return () => cancelAnimationFrame(raf)
  }, [playing, perFrame, mach]) // eslint-disable-line react-hooks/exhaustive-deps

  const btn = 'px-3 py-1 rounded border border-slate-600 text-sm hover:bg-slate-700'
  return (
    <div className="my-6 rounded-lg border border-slate-700 bg-slate-900 p-3 text-slate-200">
      <canvas ref={canvasRef} width={W} height={H} className="w-full h-auto rounded" />
      <div className="mt-3 flex flex-wrap items-center gap-4 text-sm">
        <label className="flex items-center gap-2">Mach
          <select className="bg-slate-800 rounded px-1" value={mach} onChange={e => setMach(+e.target.value)}>
            {[0.1, 0.03, 0.01].map(v => <option key={v} value={v}>{v}</option>)}
          </select>
        </label>
        <label className="flex items-center gap-2">P-split material CFL ν = {nu.toFixed(2)}
          <input type="range" min={0.1} max={1} step={0.05} value={nu} onChange={e => setNu(+e.target.value)} />
        </label>
        <label className="flex items-center gap-2">P-split steps/frame {perFrame}
          <input type="range" min={1} max={10} step={1} value={perFrame} onChange={e => setPerFrame(+e.target.value)} />
        </label>
        <button className={btn} onClick={() => setPlaying(!playing)}>{playing ? 'Pause' : 'Play'}</button>
        <button className={btn} onClick={() => advance(1)}>Step</button>
        <button className={btn} onClick={() => { reset(); setPlaying(false) }}>Reset</button>
      </div>
      <div className="mt-2 text-xs text-slate-300">
        <div>lap {read.lap.toFixed(3)} / {LAPS}</div>
        {read.v.map((v, j) => (
          <div key={j} style={{ color: RUNS[j].col }}>
            {RUNS[j].label}: steps {v.steps}, peak kept {v.dead ? 'blow-up' : v.pk.toFixed(3)}, p-wave kept {v.dead ? '—' : v.ac.toExponential(2)}
          </div>
        ))}
      </div>
    </div>
  )
}
