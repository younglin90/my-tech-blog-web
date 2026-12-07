'use client'

import { useEffect, useRef, useState } from 'react'

const W = 680
const H = 460
const COL = { rect: '#f59e0b', ibeam: '#38bdf8' }
type Shape = 'rect' | 'ibeam'

// same as fiber_section() in the Python: cell-centred n x n fibres
function fiberSection(shape: Shape, n: number, flangeB: number) {
  const B = shape === 'rect' ? 20 : flangeB, Hh = shape === 'rect' ? 80 : 120, tf = 6, tw = 4
  const ys: number[] = [], zs: number[] = []
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    const y = ((i + 0.5) / n) * Hh - Hh / 2, z = ((j + 0.5) / n) * B - B / 2
    if (shape === 'rect' || Math.abs(y) >= Hh / 2 - tf || Math.abs(z) <= tw / 2) { ys.push(y); zs.push(z) }
  }
  const dA = (Hh / n) * (B / n)
  let Iy = 0, Iz = 0, Iyz = 0
  for (let k = 0; k < ys.length; k++) { Iz += ys[k] * ys[k] * dA; Iy += zs[k] * zs[k] * dA; Iyz += ys[k] * zs[k] * dA }
  return { y: Float64Array.from(ys), z: Float64Array.from(zs), dA, Iy, Iz, Iyz, B, H: Hh, area: ys.length * dA }
}
type Sec = ReturnType<typeof fiberSection>

// same as fiber_stress(): solve the 2x2 equilibrium for curvatures, then sigma on every fibre
function fiberStress(s: Sec, M: number, thetaDeg: number) {
  const th = (thetaDeg * Math.PI) / 180
  const Mz = M * Math.cos(th), My = M * Math.sin(th)
  const det = s.Iz * s.Iy - s.Iyz * s.Iyz
  const kz = (s.Iy * Mz + s.Iyz * My) / det, ky = (s.Iyz * Mz + s.Iz * My) / det
  let smax = 0
  for (let k = 0; k < s.y.length; k++) { const v = Math.abs(-(kz * s.y[k] - ky * s.z[k])); if (v > smax) smax = v }
  return { kz, ky, smax, beta: (Math.atan2(ky, kz) * 180) / Math.PI }
}

type Run = { sec: Sec; s0: number; hist: [number, number, number][]; cur: ReturnType<typeof fiberStress> }

function newRun(shape: Shape, n: number, flangeB: number): Run {
  const sec = fiberSection(shape, n, flangeB)
  const cur = fiberStress(sec, 1e6, 0)
  return { sec, s0: cur.smax, hist: [[0, 0, 1]], cur }
}

export function FiberSectionTiltSweepRace() {
  const cvRef = useRef<HTMLCanvasElement>(null)
  const [n, setN] = useState(200)
  const [dth, setDth] = useState(1)
  const [flangeB, setFlangeB] = useState(60)
  const [playing, setPlaying] = useState(false)
  const [, setTick] = useState(0)
  const sim = useRef({ th: 0, R: newRun('rect', 200, 60), I: newRun('ibeam', 200, 60) })

  const reset = (nn = n, fb = flangeB) => { sim.current = { th: 0, R: newRun('rect', nn, fb), I: newRun('ibeam', nn, fb) }; setTick((t) => t + 1) }
  const advance = () => {
    const s = sim.current
    if (s.th >= 90) return false
    s.th = Math.min(90, s.th + dth)
    for (const r of [s.R, s.I]) { r.cur = fiberStress(r.sec, 1e6, s.th); r.hist.push([s.th, r.cur.beta, r.cur.smax / r.s0]) }
    return true
  }

  useEffect(() => {
    const cv = cvRef.current
    if (!cv) return
    const ctx = cv.getContext('2d')!
    let raf = 0, frame = 0
    const drawSec = (r: Run, cx: number, cy: number, label: string, col: string) => {
      const { sec, cur } = r
      const sc = 150 / Math.max(sec.H, sec.B)
      const G = 48 // draw on a coarse raster; stresses use the same formula as the fibres
      const sAt = (y: number, z: number) => -(cur.kz * y - cur.ky * z) / cur.smax
      for (let i = 0; i < G; i++) for (let j = 0; j < G; j++) {
        const y = sec.H / 2 - ((i + 0.5) / G) * sec.H, z = -sec.B / 2 + ((j + 0.5) / G) * sec.B
        if (label === 'rect' ? false : !(Math.abs(y) >= sec.H / 2 - 6 || Math.abs(z) <= 2)) continue
        const v = Math.max(-1, Math.min(1, sAt(y, z))), a = Math.abs(v)
        ctx.fillStyle = v >= 0 ? `rgb(${60 + 190 * a},${70 - 20 * a},${80 - 40 * a})` : `rgb(${50 - 20 * a},${90 + 60 * a},${110 + 140 * a})`
        ctx.fillRect(cx + (-sec.B / 2 + (j / G) * sec.B) * sc, cy - (sec.H / 2 - (i / G) * sec.H) * sc, (sec.B / G) * sc + 1, (sec.H / G) * sc + 1)
      }
      const b = (cur.beta * Math.PI) / 180, L = 95
      ctx.strokeStyle = '#facc15'; ctx.lineWidth = 2; ctx.setLineDash([5, 4])
      ctx.beginPath(); ctx.moveTo(cx - L * Math.cos(b), cy + L * Math.sin(b)); ctx.lineTo(cx + L * Math.cos(b), cy - L * Math.sin(b)); ctx.stroke(); ctx.setLineDash([])
      ctx.fillStyle = col; ctx.font = '13px sans-serif'
      ctx.fillText(`${label}  Iz/Iy=${(sec.Iz / sec.Iy).toFixed(2)}`, cx - 70, cy - 105)
      ctx.fillStyle = '#e2e8f0'; ctx.font = '12px monospace'
      ctx.fillText(`beta=${cur.beta.toFixed(2)}  s/s0=${(cur.smax / r.s0).toFixed(3)}`, cx - 80, cy + 112)
    }
    const graph = (x: number, y: number, w: number, h: number, idx: 1 | 2, ymax: number, title: string) => {
      ctx.strokeStyle = '#475569'; ctx.lineWidth = 1; ctx.strokeRect(x, y, w, h)
      ctx.fillStyle = '#94a3b8'; ctx.font = '12px sans-serif'; ctx.fillText(title, x, y - 6)
      ctx.fillText('0', x - 8, y + h + 12); ctx.fillText('90 deg', x + w - 30, y + h + 12); ctx.fillText(ymax.toFixed(0), x + 3, y + 12)
      for (const key of ['rect', 'ibeam'] as Shape[]) {
        const r = key === 'rect' ? sim.current.R : sim.current.I
        ctx.strokeStyle = COL[key]; ctx.lineWidth = 2; ctx.beginPath()
        r.hist.forEach((p, k) => { const X = x + (p[0] / 90) * w, Y = y + h - (p[idx] / ymax) * h; k ? ctx.lineTo(X, Y) : ctx.moveTo(X, Y) })
        ctx.stroke()
      }
    }
    const loop = () => {
      frame++
      if (playing && frame % 2 === 0 && !advance()) setPlaying(false)
      ctx.fillStyle = '#0b1220'; ctx.fillRect(0, 0, W, H)
      drawSec(sim.current.R, 110, 130, 'rect', COL.rect)
      drawSec(sim.current.I, 300, 130, 'ibeam', COL.ibeam)
      const ymax = Math.ceil(Math.max(4, ...sim.current.I.hist.map((p) => p[2]), ...sim.current.R.hist.map((p) => p[2])) + 0.5)
      graph(440, 30, 220, 160, 1, 90, 'neutral-axis angle beta (deg)')
      graph(60, 290, 600, 140, 2, ymax, 'sigma_max / sigma_0 (load tilt theta on x-axis)')
      ctx.fillStyle = '#e2e8f0'; ctx.font = '14px monospace'
      ctx.fillText(`theta = ${sim.current.th.toFixed(1)} deg`, 440, 225)
      ctx.fillStyle = COL.rect; ctx.fillText('— rect 20x80', 440, 248)
      ctx.fillStyle = COL.ibeam; ctx.fillText(`— I ${flangeB}x120`, 560, 248)
      if (frame % 12 === 0) setTick((t) => t + 1)
      raf = requestAnimationFrame(loop)
    }
    raf = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(raf)
  })

  const btn = { padding: '6px 10px', borderRadius: 6, background: '#1e293b', color: '#e2e8f0', border: '1px solid #475569' }
  const { R, I } = sim.current
  return (
    <div style={{ border: '1px solid #334155', borderRadius: 12, padding: 12, margin: '1.5rem 0', background: '#0b1220', color: '#e2e8f0' }}>
      <canvas ref={cvRef} width={W} height={H} style={{ width: '100%', height: 'auto', display: 'block', borderRadius: 8 }} />
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(150px,1fr))', gap: 10, marginTop: 10, fontSize: 14 }}>
        <label>fibres n x n: {n}
          <input type="range" min={10} max={200} step={10} value={n} onChange={(e) => { const v = Number(e.target.value); setPlaying(false); setN(v); reset(v) }} style={{ width: '100%' }} />
        </label>
        <label>sweep step: {dth} deg
          <input type="range" min={0.5} max={5} step={0.5} value={dth} onChange={(e) => setDth(Number(e.target.value))} style={{ width: '100%' }} />
        </label>
        <label style={{ color: COL.ibeam }}>I flange width B: {flangeB} mm
          <input type="range" min={20} max={120} step={10} value={flangeB} onChange={(e) => { const v = Number(e.target.value); setPlaying(false); setFlangeB(v); reset(n, v) }} style={{ width: '100%' }} />
        </label>
        <div style={{ display: 'flex', gap: 6, alignItems: 'end' }}>
          <button style={btn} onClick={() => setPlaying((p) => !p)}>{playing ? 'Pause' : 'Play'}</button>
          <button style={btn} onClick={() => { setPlaying(false); advance(); setTick((t) => t + 1) }}>Step</button>
          <button style={btn} onClick={() => { setPlaying(false); reset() }}>Reset</button>
        </div>
      </div>
      <div style={{ marginTop: 8, fontFamily: 'monospace', fontSize: 13, color: '#cbd5e1' }}>
        rect: A={R.sec.area.toFixed(0)} mm² sigma0={(R.s0).toFixed(1)} MPa  |  I: A={I.sec.area.toFixed(0)} mm² sigma0={(I.s0).toFixed(1)} MPa
      </div>
    </div>
  )
}
