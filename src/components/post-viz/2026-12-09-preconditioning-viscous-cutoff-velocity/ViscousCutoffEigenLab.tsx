'use client'

import { useEffect, useRef, useState } from 'react'

const W = 680
const H = 400
const N = 40
const CFL = 0.8
const RES = [100, 10, 1, 0.3, 0.1, 0.03, 0.01]
const MACHS = [0.2, 0.1, 0.05, 0.02, 0.01]

type C = [number, number]
const cadd = (a: C, b: C): C => [a[0] + b[0], a[1] + b[1]]
const csub = (a: C, b: C): C => [a[0] - b[0], a[1] - b[1]]
const cmul = (a: C, b: C): C => [a[0] * b[0] - a[1] * b[1], a[0] * b[1] + a[1] * b[0]]
const csqrt = (a: C): C => {
  const r = Math.hypot(a[0], a[1])
  const re = Math.sqrt(Math.max(0, (r + a[0]) / 2))
  const im = Math.sqrt(Math.max(0, (r - a[0]) / 2)) * (a[1] < 0 ? -1 : 1)
  return [re, im]
}

// Fourier footprint of dtau * L(k) for the preconditioned (p,u,T) model
function footprint(beta: number, M: number, re: number) {
  const U = M
  const dx = 1 / N
  const nu = (U * dx) / re
  const a = (beta * beta * U), b = beta * beta, cc = 1, d = U
  const tr = a + d
  const disc = Math.sqrt((a - d) * (a - d) + 4 * b * cc)
  const lp = (tr + disc) / 2, lm = (tr - disc) / 2
  const ap = Math.abs(lp), am = Math.abs(lm)
  // |M| = (|l+|(M - l- I) - |l-|(M - l+ I)) / (l+ - l-)
  const k = 1 / (lp - lm)
  const Ab = [
    (ap * (a - lm) - am * (a - lp)) * k, (ap - am) * b * k,
    (ap - am) * cc * k, (ap * (d - lm) - am * (d - lp)) * k,
  ]
  const lamMax = Math.max(ap, am, U)
  const dtau = CFL / (lamMax / dx + (2 * nu) / (dx * dx))
  const pts: { z: C; T: boolean }[] = []
  let gmax = 0
  for (let j = 1; j <= N; j++) {
    const th = (Math.PI * j) / N / 1.0
    const s = Math.sin(th) / dx
    const q = (4 * Math.sin(th / 2) ** 2) / (dx * dx)
    // L = -M i s - (dx/2)|M| q - V q
    const L: C[] = [
      [-(dx / 2) * Ab[0] * q, -a * s], [-(dx / 2) * Ab[1] * q, -b * s],
      [-(dx / 2) * Ab[2] * q, -cc * s], [-(dx / 2) * Ab[3] * q - nu * q, -d * s],
    ]
    const t = cadd(L[0], L[3])
    const det = csub(cmul(L[0], L[3]), cmul(L[1], L[2]))
    const sq = csqrt(csub(cmul(t, t), cmul([4, 0], det)))
    const e1: C = [(t[0] + sq[0]) / 2, (t[1] + sq[1]) / 2]
    const e2: C = [(t[0] - sq[0]) / 2, (t[1] - sq[1]) / 2]
    const eT: C = [-((U * dx) / 2 + nu) * q, -U * s]
    for (const [e, isT] of [[e1, false], [e2, false], [eT, true]] as [C, boolean][]) {
      const z: C = [e[0] * dtau, e[1] * dtau]
      pts.push({ z, T: isT })
      gmax = Math.max(gmax, Math.hypot(1 + z[0], z[1]))
    }
  }
  const steps = gmax < 1 ? Math.log(1e-6) / Math.log(gmax) : Infinity
  return { pts, gmax, steps, nu, dtau, lamMax }
}

export function ViscousCutoffEigenLab() {
  const cv = useRef<HTMLCanvasElement>(null)
  const [ri, setRi] = useState(4)
  const [mi, setMi] = useState(2)
  const [lb, setLb] = useState(0.5) // position of log(beta) between log U and log c
  const [playing, setPlaying] = useState(false)
  const st = useRef({ lb: 0.5, dir: 1 })
  const [info, setInfo] = useState({ beta: 0, steps: 0, g: 0 })

  const draw = () => {
    const c = cv.current
    if (!c) return
    const g = c.getContext('2d')
    if (!g) return
    const M = MACHS[mi], re = RES[ri], U = M
    const lU = Math.log10(U)
    const beta = 10 ** (lU + st.current.lb * (0 - lU))
    const f = footprint(beta, M, re)
    g.fillStyle = '#0f172a'; g.fillRect(0, 0, W, H)
    // left: complex plane of dtau*lambda with explicit-Euler unit circle centered at -1
    const cx = 200, cy = 190, R = 110
    g.strokeStyle = '#334155'; g.lineWidth = 1
    g.beginPath(); g.moveTo(20, cy); g.lineTo(360, cy); g.moveTo(cx + R, 30); g.lineTo(cx + R, 350); g.stroke()
    g.strokeStyle = '#94a3b8'; g.setLineDash([4, 4])
    g.beginPath(); g.arc(cx, cy, R, 0, 2 * Math.PI); g.stroke(); g.setLineDash([])
    g.fillStyle = '#94a3b8'; g.font = '12px sans-serif'
    g.fillText('Re(Δτλ)', 300, cy - 6); g.fillText('Im(Δτλ)', cx + R + 6, 42)
    g.fillText('0', cx + R + 4, cy + 14); g.fillText('−2', cx - R - 14, cy + 14)
    g.fillText('slow modes pile up at 0 →', cx - 40, 360)
    for (const p of f.pts) {
      const X = cx + R + p.z[0] * R, Y = cy - p.z[1] * R
      const gm = Math.hypot(1 + p.z[0], p.z[1])
      g.fillStyle = p.T ? '#fbbf24' : gm > 0.995 ? '#f87171' : '#60a5fa'
      g.beginPath(); g.arc(X, Y, 3, 0, 2 * Math.PI); g.fill()
    }
    // right: estimated iterations vs beta
    const x0 = 420, x1 = 660, y0 = 340, y1 = 50
    const lmin = lU, lmax = 0
    let smax = 1
    const curve: [number, number][] = []
    for (let i = 0; i <= 80; i++) {
      const l = lmin + ((lmax - lmin) * i) / 80
      const s = footprint(10 ** l, M, re).steps
      curve.push([l, s]); if (isFinite(s)) smax = Math.max(smax, s)
    }
    const ly = (s: number) => {
      const v = Math.log10(Math.max(10, Math.min(s, 1e6)))
      return y0 - ((v - 1) / 5) * (y0 - y1)
    }
    const lx = (l: number) => x0 + ((l - lmin) / (lmax - lmin)) * (x1 - x0)
    g.strokeStyle = '#475569'; g.strokeRect(x0, y1, x1 - x0, y0 - y1)
    g.fillStyle = '#94a3b8'
    for (let e = 1; e <= 6; e++) { const y = ly(10 ** e); g.fillText(`1e${e}`, x0 - 30, y + 4) }
    g.fillText('iterations to 1e-6 (estimate)', x0, y1 - 8)
    g.fillText('β (log, from U to c)', x0 + 60, y0 + 30)
    g.strokeStyle = '#a78bfa'; g.lineWidth = 2; g.beginPath()
    curve.forEach(([l, s], i) => { const X = lx(l), Y = ly(isFinite(s) ? s : 1e6); i ? g.lineTo(X, Y) : g.moveTo(X, Y) })
    g.stroke(); g.lineWidth = 1
    const mark = (l: number, lab: string, col: string) => {
      if (l < lmin - 1e-9 || l > lmax + 1e-9) return
      g.strokeStyle = col; g.setLineDash([3, 3]); g.beginPath(); g.moveTo(lx(l), y1); g.lineTo(lx(l), y0); g.stroke(); g.setLineDash([])
      g.fillStyle = col; g.fillText(lab, lx(l) + 3, y0 + 14)
    }
    mark(lU, 'U', '#34d399'); mark(0, 'c', '#f87171'); mark(Math.log10(f.nu * N), 'ν/Δx', '#fbbf24')
    g.fillStyle = '#ffffff'; g.beginPath(); g.arc(lx(Math.log10(beta)), ly(isFinite(f.steps) ? f.steps : 1e6), 5, 0, 2 * Math.PI); g.fill()
    return { beta, steps: f.steps, g: f.gmax }
  }

  useEffect(() => {
    let raf = 0, fr = 0
    const loop = () => {
      if (playing) {
        const s = st.current
        s.lb += 0.004 * s.dir
        if (s.lb > 1) { s.lb = 1; s.dir = -1 }
        if (s.lb < 0) { s.lb = 0; s.dir = 1 }
      }
      const r = draw()
      if (r && fr++ % 12 === 0) { setInfo(r); if (playing) setLb(st.current.lb) }
      raf = requestAnimationFrame(loop)
    }
    raf = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(raf)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playing, ri, mi])

  const lab: React.CSSProperties = { fontSize: 13, display: 'flex', flexDirection: 'column', gap: 4, flex: '1 1 180px' }
  return (
    <div style={{ background: '#0b1220', borderRadius: 12, padding: 12, color: '#e2e8f0', margin: '1.5rem 0' }}>
      <canvas ref={cv} width={W} height={H} style={{ width: '100%', height: 'auto', display: 'block' }} />
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, marginTop: 8 }}>
        <label style={lab}>Cell Reynolds UΔx/ν = {RES[ri]}
          <input type="range" min={0} max={RES.length - 1} value={ri} onChange={(e) => setRi(Number(e.target.value))} />
        </label>
        <label style={lab}>Mach U/c = {MACHS[mi]}
          <input type="range" min={0} max={MACHS.length - 1} value={mi} onChange={(e) => setMi(Number(e.target.value))} />
        </label>
        <label style={lab}>β = {info.beta.toExponential(2)}
          <input type="range" min={0} max={1} step={0.005} value={lb} onChange={(e) => { const v = Number(e.target.value); st.current.lb = v; setLb(v); setPlaying(false) }} />
        </label>
      </div>
      <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginTop: 8, flexWrap: 'wrap', fontSize: 13 }}>
        <button onClick={() => setPlaying((v) => !v)}>{playing ? 'Pause sweep' : 'Sweep β'}</button>
        <span>max |1+Δτλ| = {info.g.toFixed(5)}</span>
        <span>· est. iterations ≈ {isFinite(info.steps) ? Math.round(info.steps) : '∞'}</span>
        <span style={{ color: '#94a3b8' }}>blue: p–u modes · yellow: T (entropy) modes · red: |1+Δτλ| &gt; 0.995</span>
      </div>
    </div>
  )
}
