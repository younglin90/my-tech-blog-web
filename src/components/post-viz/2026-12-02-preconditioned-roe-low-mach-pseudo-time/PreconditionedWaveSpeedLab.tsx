'use client'

import { useEffect, useRef, useState } from 'react'

const W = 680
const H = 400
const N = 50
const CFL = 0.8
const COL = ['#f87171', '#60a5fa', '#a3e635']
const NAMES = ['u + c  (λ₁)', 'u − c  (λ₂)', 'u  (entropy, λ₃)']

function eig(M: number, pre: boolean) {
  const u = M
  const b2 = pre ? Math.min(1, M * M) : 1
  const Vd = 0.5 * (1 + b2) * u
  const D = Math.sqrt(Vd * Vd + b2 * (1 - u * u))
  return { b2, lam: [Vd + D, Vd - D, u] }
}

export function PreconditionedWaveSpeedLab() {
  const cvRef = useRef<HTMLCanvasElement>(null)
  const [logM, setLogM] = useState(-2)
  const [pre, setPre] = useState(false)
  const [playing, setPlaying] = useState(true)
  const [, setTick] = useState(0)
  const st = useRef({ it: 0, pos: [0.5, 0.5, 0.5], out: [-1, -1, -1] })
  const cfg = useRef({ M: 0.01, pre: false, playing: true })
  const M = Math.pow(10, logM)
  cfg.current = { M, pre, playing }

  const reset = () => {
    st.current = { it: 0, pos: [0.5, 0.5, 0.5], out: [-1, -1, -1] }
    setTick((v) => v + 1)
  }

  const step = () => {
    const { lam } = eig(cfg.current.M, cfg.current.pre)
    const lmax = Math.max(...lam.map(Math.abs))
    const dtau = (CFL / N) / lmax
    const s = st.current
    s.it++
    for (let k = 0; k < 3; k++) {
      if (s.out[k] >= 0) continue
      s.pos[k] += lam[k] * dtau
      if (s.pos[k] > 1 || s.pos[k] < 0) s.out[k] = s.it
    }
  }

  const draw = () => {
    const cv = cvRef.current
    if (!cv) return
    const g = cv.getContext('2d')!
    const { lam, b2 } = eig(cfg.current.M, cfg.current.pre)
    const s = st.current
    g.fillStyle = '#0b1220'
    g.fillRect(0, 0, W, H)
    // domain with cells
    const x0 = 40, x1 = W - 40, yb = 70
    g.fillStyle = '#1e293b'
    g.fillRect(x0, yb - 18, x1 - x0, 36)
    g.strokeStyle = '#334155'
    for (let i = 0; i <= N; i++) {
      const x = x0 + ((x1 - x0) * i) / N
      g.beginPath(); g.moveTo(x, yb - 18); g.lineTo(x, yb + 18); g.stroke()
    }
    g.fillStyle = '#94a3b8'
    g.font = '13px sans-serif'
    g.fillText(`1D duct, ${N} cells — a disturbance released at x = 0.5`, x0, 30)
    g.fillText('x = 0', x0 - 10, yb + 36)
    g.fillText('x = 1', x1 - 20, yb + 36)
    for (let k = 0; k < 3; k++) {
      const p = Math.min(1, Math.max(0, s.pos[k]))
      const x = x0 + (x1 - x0) * p
      g.fillStyle = COL[k]
      g.globalAlpha = s.out[k] >= 0 ? 0.35 : 1
      g.beginPath(); g.arc(x, yb - 26 + k * 0, 7, 0, 2 * Math.PI); g.fill()
      g.fillRect(x - 1.5, yb - 18, 3, 36)
      g.globalAlpha = 1
    }
    // bar chart of |lambda| / max
    const lmax = Math.max(...lam.map(Math.abs))
    const by = 150, bh = 26
    g.fillStyle = '#e2e8f0'
    g.fillText('Wave speeds in pseudo-time, |λ| / max|λ|  (explicit Δτ is set by the fastest one)', x0, by - 14)
    for (let k = 0; k < 3; k++) {
      const y = by + k * (bh + 14)
      const r = Math.abs(lam[k]) / lmax
      g.fillStyle = '#1e293b'
      g.fillRect(x0 + 130, y, x1 - x0 - 130, bh)
      g.fillStyle = COL[k]
      g.fillRect(x0 + 130, y, Math.max(2, (x1 - x0 - 130) * r), bh)
      g.fillStyle = '#e2e8f0'
      g.fillText(NAMES[k], x0, y + 18)
      g.fillStyle = '#0b1220'
      g.fillText(`${lam[k].toExponential(2)}`, x0 + 136, y + 18)
    }
    const amin = Math.min(...lam.map(Math.abs))
    const kappa = lmax / amin
    const need = Math.ceil((0.5 * N * kappa) / CFL)
    const yy = by + 3 * (bh + 14) + 16
    g.fillStyle = '#e2e8f0'
    g.font = '15px sans-serif'
    g.fillText(`M = ${cfg.current.M.toFixed(4)}   β² = ${b2.toExponential(2)}   κ = max|λ|/min|λ| = ${kappa.toFixed(2)}`, x0, yy)
    g.fillText(`iteration ${s.it}  ·  slowest wave needs ≈ ${need} iterations to leave`, x0, yy + 24)
    g.font = '13px sans-serif'
    g.fillStyle = '#94a3b8'
    const outs = s.out.map((o, k) => (o >= 0 ? `${['λ₁', 'λ₂', 'λ₃'][k]} left at ${o}` : '')).filter(Boolean).join('  ·  ')
    g.fillText(outs || 'no wave has left the domain yet', x0, yy + 48)
  }

  useEffect(() => {
    let raf = 0
    let f = 0
    const loop = () => {
      if (cfg.current.playing) {
        const s = st.current
        if (s.out.every((o) => o >= 0)) { /* all out: hold */ } else step()
        if (++f % 12 === 0) setTick((v) => v + 1)
      }
      draw()
      raf = requestAnimationFrame(loop)
    }
    raf = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(raf)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return (
    <div style={{ border: '1px solid #334155', borderRadius: 12, padding: 12, margin: '1.5rem 0', background: '#0b1220', color: '#e2e8f0' }}>
      <canvas ref={cvRef} width={W} height={H} style={{ width: '100%', height: 'auto', display: 'block', borderRadius: 8 }} />
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(180px,1fr))', gap: 10, marginTop: 10, fontSize: 14 }}>
        <label>
          Mach number M: {M.toFixed(4)}
          <input type="range" min={-3} max={-0.1} step={0.05} value={logM} onChange={(e) => { setLogM(Number(e.target.value)); reset() }} style={{ width: '100%' }} />
        </label>
        <label style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <input type="checkbox" checked={pre} onChange={(e) => { setPre(e.target.checked); reset() }} />
          Preconditioning (β² = M²)
        </label>
      </div>
      <div style={{ display: 'flex', gap: 8, marginTop: 8, flexWrap: 'wrap', alignItems: 'center' }}>
        <button onClick={() => setPlaying((v) => !v)}>{playing ? 'Pause' : 'Play'}</button>
        <button onClick={() => { step(); draw(); setTick((v) => v + 1) }}>Step</button>
        <button onClick={reset}>Reset</button>
        <span style={{ fontSize: 13, color: '#94a3b8' }}>one frame = one explicit pseudo-time iteration at CFL 0.8</span>
      </div>
    </div>
  )
}
