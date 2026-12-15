'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'

// ---------- shared math (same as the Python smoothing_factor, c = 1, dx = dy = 1) ----------
export type C = [number, number]
const cadd = (a: C, b: C): C => [a[0] + b[0], a[1] + b[1]]
const csub = (a: C, b: C): C => [a[0] - b[0], a[1] - b[1]]
const cmul = (a: C, b: C): C => [a[0] * b[0] - a[1] * b[1], a[0] * b[1] + a[1] * b[0]]
const cdiv = (a: C, b: C): C => {
  const d = b[0] * b[0] + b[1] * b[1] || 1e-300
  return [(a[0] * b[0] + a[1] * b[1]) / d, (a[1] * b[0] - a[0] * b[1]) / d]
}
const cabs = (a: C) => Math.hypot(a[0], a[1])

export type Setup = { PA: number[][]; PB: number[][]; aA: number[][]; aB: number[][]; dtau: number; eps: number }

// |K| for a 2x2 real matrix with real distinct eigenvalues
function abs2(k11: number, k12: number, k21: number, k22: number) {
  const tr = k11 + k22
  const disc = Math.sqrt(Math.max(0, (k11 - k22) ** 2 + 4 * k12 * k21))
  const l1 = (tr + disc) / 2
  const l2 = (tr - disc) / 2
  const a1 = Math.abs(l1)
  const a2 = Math.abs(l2)
  const d = l1 - l2 || 1e-300
  // (|l1|(K - l2 I) - |l2|(K - l1 I)) / (l1 - l2)
  return {
    m: [
      [(a1 * (k11 - l2) - a2 * (k11 - l1)) / d, ((a1 - a2) * k12) / d],
      [((a1 - a2) * k21) / d, (a1 * (k22 - l2) - a2 * (k22 - l1)) / d],
    ],
    rho: Math.max(a1, a2),
  }
}

export function setup(M: number, angDeg: number, epsMin: number, pc: boolean, cfl: number): Setup {
  const a = (angDeg * Math.PI) / 180
  const u = M * Math.cos(a)
  const v = M * Math.sin(a)
  const eps = pc ? Math.min(1, Math.max(M * M, epsMin)) : 1
  // variables (p', u, v); P = diag(eps, 1, 1)
  const PA = [[eps * u, eps, 0], [1, u, 0], [0, 0, u]]
  const PB = [[eps * v, 0, eps], [0, v, 0], [1, 0, v]]
  const xa = abs2(eps * u, eps, 1, u)
  const xb = abs2(eps * v, eps, 1, v)
  const aA = [[xa.m[0][0], xa.m[0][1], 0], [xa.m[1][0], xa.m[1][1], 0], [0, 0, Math.abs(u)]]
  const aB = [[xb.m[0][0], 0, xb.m[0][1]], [0, Math.abs(v), 0], [xb.m[1][0], 0, xb.m[1][1]]]
  const rA = Math.max(xa.rho, Math.abs(u))
  const rB = Math.max(xb.rho, Math.abs(v))
  return { PA, PB, aA, aB, dtau: cfl / (rA + rB), eps }
}

// amplification matrix G = I - dtau * S(kx, ky), complex 3x3
export function ampMatrix(s: Setup, kx: number, ky: number): C[][] {
  const sx = Math.sin(kx), cx = 1 - Math.cos(kx), sy = Math.sin(ky), cy = 1 - Math.cos(ky)
  const G: C[][] = []
  for (let i = 0; i < 3; i++) {
    G.push([])
    for (let j = 0; j < 3; j++) {
      const re = cx * s.aA[i][j] + cy * s.aB[i][j]
      const im = sx * s.PA[i][j] + sy * s.PB[i][j]
      G[i].push([(i === j ? 1 : 0) - s.dtau * re, -s.dtau * im])
    }
  }
  return G
}

// spectral radius of a complex 3x3 via characteristic cubic + Durand-Kerner
export function specRad(G: C[][]): number {
  const tr = cadd(cadd(G[0][0], G[1][1]), G[2][2])
  const m = (a: number, b: number) => csub(cmul(G[a][a], G[b][b]), cmul(G[a][b], G[b][a]))
  const c2 = cadd(cadd(m(0, 1), m(0, 2)), m(1, 2))
  const det = cadd(
    csub(
      cmul(G[0][0], csub(cmul(G[1][1], G[2][2]), cmul(G[1][2], G[2][1]))),
      cmul(G[0][1], csub(cmul(G[1][0], G[2][2]), cmul(G[1][2], G[2][0]))),
    ),
    cmul(G[0][2], csub(cmul(G[1][0], G[2][1]), cmul(G[1][1], G[2][0]))),
  )
  // p(z) = z^3 - tr z^2 + c2 z - det
  const p = (z: C) => csub(cadd(csub(cmul(cmul(z, z), z), cmul(tr, cmul(z, z))), cmul(c2, z)), det)
  let r: C[] = [[0.4, 0.9], [-0.65, 0.72], [0.36, -0.93]]
  for (let it = 0; it < 60; it++) {
    const nr: C[] = r.map((zi, i) => {
      let den: C = [1, 0]
      r.forEach((zj, j) => { if (j !== i) den = cmul(den, csub(zi, zj)) })
      return csub(zi, cdiv(p(zi), den))
    })
    r = nr
  }
  return Math.max(...r.map(cabs))
}

export function matVec(G: C[][], q: C[]): C[] {
  return G.map((row) => row.reduce<C>((acc, g, j) => cadd(acc, cmul(g, q[j])), [0, 0]))
}

// ---------- concept viz: one Fourier error mode under pseudo-time stepping ----------
const W = 680
const H = 440
const NG = 24
const MODES = [-8, -6, -4, -2, 0, 2, 4, 6, 8] // multiples of pi/8

type Run = { q: C[]; hist: number[] }
const q0 = (): C[] => [[1 / Math.sqrt(3), 0], [1 / Math.sqrt(3), 0], [1 / Math.sqrt(3), 0]]
const norm = (q: C[]) => Math.sqrt(q.reduce((s, z) => s + z[0] * z[0] + z[1] * z[1], 0))

export function PrecondModeDampingLab() {
  const [logM, setLogM] = useState(-2)
  const [ang, setAng] = useState(0)
  const [ix, setIx] = useState(4) // kx = 0
  const [iy, setIy] = useState(8) // ky = pi
  const [playing, setPlaying] = useState(false)
  const [info, setInfo] = useState({ it: 0, n0: 1, n1: 1, r0: 1, r1: 1 })
  const cvs = useRef<HTMLCanvasElement>(null)
  const runs = useRef<Run[]>([{ q: q0(), hist: [1] }, { q: q0(), hist: [1] }])
  const it = useRef(0)

  const M = Math.pow(10, logM)
  const kx = (MODES[ix] * Math.PI) / 8
  const ky = (MODES[iy] * Math.PI) / 8
  const Gs = useMemo(() => [setup(M, ang, 0, false, 0.8), setup(M, ang, 0, true, 0.8)].map((s) => ampMatrix(s, kx, ky)), [M, ang, kx, ky])
  const rhos = useMemo(() => Gs.map(specRad), [Gs])

  const reset = useCallback(() => {
    runs.current = [{ q: q0(), hist: [1] }, { q: q0(), hist: [1] }]
    it.current = 0
  }, [])
  useEffect(() => { reset() }, [logM, ang, ix, iy, reset])

  const draw = useCallback(() => {
    const ctx = cvs.current?.getContext('2d')
    if (!ctx) return
    ctx.clearRect(0, 0, W, H)
    ctx.font = '12px sans-serif'
    const titles = ['No preconditioning', 'Weiss–Smith  P = diag(M², 1, 1)']
    const cell = 9
    runs.current.forEach((run, k) => {
      const ox = 20 + k * 240
      const oy = 30
      ctx.fillStyle = '#334155'
      ctx.fillText(titles[k], ox, 20)
      const amp = norm(run.q)
      for (let i = 0; i < NG; i++) for (let j = 0; j < NG; j++) {
        // error pattern Re( sum(q) e^{i(kx i + ky j)} ) / sqrt(3)
        const ph = kx * i + ky * j
        let val = 0
        run.q.forEach((z) => { val += z[0] * Math.cos(ph) - z[1] * Math.sin(ph) })
        val /= Math.sqrt(3)
        const t = Math.max(-1, Math.min(1, val))
        const r = t > 0 ? 255 : Math.round(255 * (1 + t))
        const b = t < 0 ? 255 : Math.round(255 * (1 - t))
        const g = Math.round(255 * (1 - Math.abs(t)))
        ctx.fillStyle = `rgb(${r},${g},${b})`
        ctx.fillRect(ox + i * cell, oy + (NG - 1 - j) * cell, cell, cell)
      }
      ctx.strokeStyle = '#94a3b8'
      ctx.strokeRect(ox, oy, NG * cell, NG * cell)
      // flow arrow
      const cx0 = ox + (NG * cell) / 2, cy0 = oy + (NG * cell) / 2
      const a = (ang * Math.PI) / 180
      ctx.strokeStyle = '#111827'
      ctx.lineWidth = 2
      ctx.beginPath(); ctx.moveTo(cx0, cy0); ctx.lineTo(cx0 + 60 * Math.cos(a), cy0 - 60 * Math.sin(a)); ctx.stroke()
      ctx.lineWidth = 1
      ctx.fillStyle = '#111827'
      ctx.fillText('flow', cx0 + 64 * Math.cos(a), cy0 - 64 * Math.sin(a))
      ctx.fillStyle = '#334155'
      ctx.fillText(`|e| = ${amp.toExponential(2)}`, ox, oy + NG * cell + 16)
    })
    // history plot (log10 |e| vs iteration)
    const px = 500, py = 30, pw = 165, ph = 216
    ctx.strokeStyle = '#94a3b8'
    ctx.strokeRect(px, py, pw, ph)
    ctx.fillStyle = '#334155'
    ctx.fillText('log10 |e|  vs  iteration', px, 20)
    const nMax = Math.max(50, it.current)
    const cols = ['#dc2626', '#2563eb']
    runs.current.forEach((run, k) => {
      ctx.strokeStyle = cols[k]
      ctx.lineWidth = 2
      ctx.beginPath()
      run.hist.forEach((h, n) => {
        const x = px + (n / nMax) * pw
        const y = py + (-Math.log10(Math.max(h, 1e-6)) / 6) * ph
        if (n === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y)
      })
      ctx.stroke()
      ctx.lineWidth = 1
    })
    ctx.fillStyle = '#64748b'
    ctx.fillText('0', px - 12, py + 8); ctx.fillText('-6', px - 16, py + ph)
    ctx.fillText(`${nMax}`, px + pw - 18, py + ph + 14)
    ctx.fillStyle = '#dc2626'; ctx.fillText('none', px + 4, py + ph + 30)
    ctx.fillStyle = '#2563eb'; ctx.fillText('preconditioned', px + 50, py + ph + 30)
    ctx.fillStyle = '#334155'
    ctx.fillText(`mode (kx, ky) = (${MODES[ix]}π/8, ${MODES[iy]}π/8)   M = ${M.toPrecision(2)}   angle = ${ang}°`, 20, 290)
    ctx.fillText(`per-step factor ρ(G):  none ${rhos[0].toFixed(5)}   preconditioned ${rhos[1].toFixed(5)}`, 20, 310)
    ctx.fillStyle = '#64748b'
    ctx.fillText('red/blue = sign of the error pattern; it fades only if ρ(G) < 1', 20, 330)
  }, [ang, ix, iy, kx, ky, M, rhos])

  const step = useCallback((n: number) => {
    for (let s = 0; s < n; s++) {
      runs.current.forEach((run, k) => {
        run.q = matVec(Gs[k], run.q)
        run.hist.push(norm(run.q))
      })
      it.current++
    }
  }, [Gs])

  useEffect(() => {
    let raf = 0
    let frame = 0
    const loop = () => {
      if (playing && it.current < 400) step(1)
      draw()
      if (++frame % 12 === 0) {
        const [a, b] = runs.current
        setInfo({ it: it.current, n0: norm(a.q), n1: norm(b.q), r0: rhos[0], r1: rhos[1] })
      }
      raf = requestAnimationFrame(loop)
    }
    raf = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(raf)
  }, [playing, step, draw, rhos])

  const btn = 'px-3 py-1 rounded border border-slate-300 text-sm hover:bg-slate-100 dark:hover:bg-slate-800'
  return (
    <div className="my-6 rounded-lg border border-slate-200 p-4 dark:border-slate-700">
      <canvas ref={cvs} width={W} height={340} className="w-full max-w-full rounded bg-white" style={{ height: 'auto' }} />
      <div className="mt-3 grid gap-2 text-sm sm:grid-cols-2">
        <label>Mach M = {M.toPrecision(2)}
          <input type="range" min={-3} max={-0.3} step={0.1} value={logM} onChange={(e) => setLogM(+e.target.value)} className="w-full" /></label>
        <label>Flow angle to grid = {ang}°
          <input type="range" min={0} max={45} step={1} value={ang} onChange={(e) => setAng(+e.target.value)} className="w-full" /></label>
        <label>kx = {MODES[ix]}π/8
          <input type="range" min={0} max={8} step={1} value={ix} onChange={(e) => setIx(+e.target.value)} className="w-full" /></label>
        <label>ky = {MODES[iy]}π/8
          <input type="range" min={0} max={8} step={1} value={iy} onChange={(e) => setIy(+e.target.value)} className="w-full" /></label>
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <button className={btn} onClick={() => setPlaying((p) => !p)}>{playing ? 'Pause' : 'Play'}</button>
        <button className={btn} onClick={() => step(1)}>Step</button>
        <button className={btn} onClick={() => { setPlaying(false); reset() }}>Reset</button>
        <button className={btn} onClick={() => { setAng(0); setIx(4); setIy(8) }}>Worst: aligned flow, (0, π)</button>
        <span className="text-xs text-slate-500">iter {info.it} · |e| none {info.n0.toExponential(1)} · precond {info.n1.toExponential(1)}</span>
      </div>
    </div>
  )
}

export default PrecondModeDampingLab
