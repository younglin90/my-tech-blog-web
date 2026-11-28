'use client'

import { useEffect, useRef, useState } from 'react'

const W = 640
const H = 420

// Linearized HLLC face pressure at low Mach: p* - p_mean ~ (rho a / 2) * f * (uL - uR)
// rho = 1, mean speed u = 1, sound speed a = 1/M.  Thornber fix: f = min(1, max|u|/a)
function starPressure(mach: number, du: number, fix: boolean) {
  const f = fix ? Math.min(1, (1 + du / 2) * mach) : 1
  const dp = (0.5 * f * du) / mach // normalized by rho u^2
  return { f, dp }
}

type Pulse = { x: number; amp: number }

export function HllcStarPressureLab() {
  const cvRef = useRef<HTMLCanvasElement>(null)
  const [logM, setLogM] = useState(-2)
  const [du, setDu] = useState(0.4)
  const [fix, setFix] = useState(false)
  const [playing, setPlaying] = useState(true)
  const [read, setRead] = useState({ pulses: 0, tracer: 0 })
  const pulsesRef = useRef<Pulse[]>([])
  const tracerRef = useRef(-0.9)
  const frameRef = useRef(0)
  const countRef = useRef(0)

  const mach = Math.pow(10, logM)
  const { f, dp } = starPressure(mach, du, fix)

  const emit = () => {
    pulsesRef.current.push({ x: 0, amp: dp })
    countRef.current += 1
  }
  const advance = () => {
    // pulses travel at the sound speed a; tracer at flow speed u = M a (visual units)
    const cVis = 0.012
    pulsesRef.current = pulsesRef.current
      .map((p) => ({ ...p, x: p.x + cVis }))
      .filter((p) => p.x < 1.05)
    tracerRef.current += cVis * mach
    if (tracerRef.current > 0.95) tracerRef.current = -0.9
  }

  const draw = () => {
    const cv = cvRef.current
    if (!cv) return
    const ctx = cv.getContext('2d')!
    ctx.fillStyle = '#0b1220'
    ctx.fillRect(0, 0, W, H)
    ctx.font = '12px JetBrains Mono, monospace'

    // ---------- tube with acoustic pulses ----------
    const tx = 40, tw = W - 80, ty = 30, th = 150
    const midY = ty + th
    const X = (s: number) => tx + ((s + 1) / 2) * tw
    const ampScale = 10 // y-range: 0..10 rho u^2
    const Yp = (a: number) => midY - (Math.min(a, ampScale) / ampScale) * (th - 10)
    ctx.strokeStyle = '#1e293b'
    for (const g of [1, 5, 10]) {
      ctx.beginPath(); ctx.moveTo(tx, Yp(g)); ctx.lineTo(tx + tw, Yp(g)); ctx.stroke()
      ctx.fillStyle = '#64748b'; ctx.fillText(String(g), tx - 22, Yp(g) + 4)
    }
    // physical scale: rho u^2
    ctx.setLineDash([6, 4]); ctx.strokeStyle = '#4ade80'
    ctx.beginPath(); ctx.moveTo(tx, Yp(1)); ctx.lineTo(tx + tw, Yp(1)); ctx.stroke(); ctx.setLineDash([])
    ctx.fillStyle = '#4ade80'; ctx.fillText('physical dp ~ rho u^2', tx + tw - 170, Yp(1) - 6)
    // axis
    ctx.strokeStyle = '#475569'; ctx.beginPath(); ctx.moveTo(tx, midY); ctx.lineTo(tx + tw, midY); ctx.stroke()
    // face
    ctx.strokeStyle = '#fbbf24'; ctx.lineWidth = 2
    ctx.beginPath(); ctx.moveTo(X(0), ty); ctx.lineTo(X(0), midY + 40); ctx.stroke(); ctx.lineWidth = 1
    ctx.fillStyle = '#fbbf24'; ctx.fillText('cell face (HLLC)', X(0) + 6, ty + 10)
    // pulses (left & right running)
    for (const p of pulsesRef.current) {
      const col = p.amp > 1.5 ? '#f87171' : '#60a5fa'
      ctx.fillStyle = col
      ctx.globalAlpha = Math.max(0.25, 1 - p.x)
      for (const s of [p.x, -p.x]) {
        const w = 10
        ctx.fillRect(X(s) - w / 2, Yp(p.amp), w, midY - Yp(p.amp))
      }
      ctx.globalAlpha = 1
      if (p.amp > ampScale) { ctx.fillText('clipped', X(p.x) + 6, ty + 24) }
    }
    // velocity arrows of L and R cells
    const arrow = (cx: number, len: number) => {
      const y = midY + 25
      ctx.strokeStyle = '#e2e8f0'; ctx.beginPath(); ctx.moveTo(cx, y); ctx.lineTo(cx + len, y); ctx.stroke()
      ctx.beginPath(); ctx.moveTo(cx + len, y); ctx.lineTo(cx + len - 6, y - 4); ctx.lineTo(cx + len - 6, y + 4); ctx.fill()
    }
    ctx.fillStyle = '#e2e8f0'
    arrow(X(-0.35), 50 * (1 + du / 2)); arrow(X(0.2), 50 * (1 - du / 2))
    ctx.fillText(`uL = ${(1 + du / 2).toFixed(2)}`, X(-0.35), midY + 45)
    ctx.fillText(`uR = ${(1 - du / 2).toFixed(2)}`, X(0.2), midY + 45)
    // tracer moving at flow speed
    ctx.fillStyle = '#c084fc'
    ctx.beginPath(); ctx.arc(X(tracerRef.current), midY - 4, 4, 0, 2 * Math.PI); ctx.fill()
    ctx.fillText('fluid parcel (speed u)', tx, midY + 62)
    ctx.fillStyle = '#94a3b8'
    ctx.fillText('p* - p_mean  [rho u^2]   pulses run at sound speed a = u/M', tx, ty - 10)

    // ---------- log-log chart ----------
    const cx = 70, cw = W - 110, cy = 250, ch = 140
    const lmMin = -3, lmMax = 0, ldMin = -1, ldMax = 3
    const PX = (lm: number) => cx + ((lm - lmMin) / (lmMax - lmMin)) * cw
    const PY = (ld: number) => cy + ch - ((Math.max(ldMin, Math.min(ldMax, ld)) - ldMin) / (ldMax - ldMin)) * ch
    ctx.strokeStyle = '#1e293b'
    for (let e = ldMin; e <= ldMax; e++) {
      ctx.beginPath(); ctx.moveTo(cx, PY(e)); ctx.lineTo(cx + cw, PY(e)); ctx.stroke()
      ctx.fillStyle = '#64748b'; ctx.fillText(`1e${e}`, cx - 40, PY(e) + 4)
    }
    for (let e = lmMin; e <= lmMax; e++) {
      ctx.fillStyle = '#64748b'; ctx.fillText(`M=1e${e}`, PX(e) - 20, cy + ch + 16)
    }
    const curve = (fx: boolean, col: string, wid: number) => {
      ctx.strokeStyle = col; ctx.lineWidth = wid; ctx.beginPath()
      for (let i = 0; i <= 120; i++) {
        const lm = lmMin + (i / 120) * (lmMax - lmMin)
        const v = starPressure(Math.pow(10, lm), du, fx).dp
        const y = PY(Math.log10(Math.max(1e-6, v)))
        i ? ctx.lineTo(PX(lm), y) : ctx.moveTo(PX(lm), y)
      }
      ctx.stroke(); ctx.lineWidth = 1
    }
    curve(false, '#f87171', fix ? 1.5 : 2.5)
    curve(true, '#60a5fa', fix ? 2.5 : 1.5)
    ctx.setLineDash([6, 4]); ctx.strokeStyle = '#4ade80'
    ctx.beginPath(); ctx.moveTo(cx, PY(0)); ctx.lineTo(cx + cw, PY(0)); ctx.stroke(); ctx.setLineDash([])
    ctx.fillStyle = '#fbbf24'
    ctx.beginPath(); ctx.arc(PX(logM), PY(Math.log10(Math.max(1e-6, dp))), 5, 0, 2 * Math.PI); ctx.fill()
    ctx.fillStyle = '#f87171'; ctx.fillText('HLLC  (f = 1): slope -1', cx + 10, cy - 8)
    ctx.fillStyle = '#60a5fa'; ctx.fillText('corrected (f ~ M): flat', cx + 220, cy - 8)
    ctx.fillStyle = '#94a3b8'; ctx.fillText('|p* - p_mean| / rho u^2', cx + 400, cy - 8)
  }

  useEffect(() => {
    let id = 0
    const loop = () => {
      if (playing) {
        frameRef.current += 1
        if (frameRef.current % 30 === 1) emit()
        advance()
        if (frameRef.current % 12 === 0) setRead({ pulses: countRef.current, tracer: tracerRef.current })
      }
      draw()
      id = requestAnimationFrame(loop)
    }
    id = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(id)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playing, logM, du, fix])

  const reset = () => {
    pulsesRef.current = []; tracerRef.current = -0.9; frameRef.current = 0; countRef.current = 0
    setRead({ pulses: 0, tracer: -0.9 })
  }

  const btn = { padding: '4px 12px', borderRadius: 6, border: '1px solid #475569', background: '#1e293b', color: '#e2e8f0', cursor: 'pointer' }
  return (
    <div style={{ border: '1px solid #334155', borderRadius: 12, padding: 12, margin: '1.5rem 0', background: '#0b1220', color: '#e2e8f0' }}>
      <canvas ref={cvRef} width={W} height={H} style={{ width: '100%', height: 'auto', display: 'block', borderRadius: 8 }} />
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(170px,1fr))', gap: 10, marginTop: 10, fontSize: 14 }}>
        <label>Mach M: <b>{mach < 0.01 ? mach.toExponential(1) : mach.toFixed(3)}</b>
          <input type="range" min={-3} max={0} step={0.05} value={logM} onChange={(e) => setLogM(Number(e.target.value))} style={{ width: '100%' }} />
        </label>
        <label>Velocity jump (uL - uR)/u: <b>{du.toFixed(2)}</b>
          <input type="range" min={0.05} max={1} step={0.05} value={du} onChange={(e) => setDu(Number(e.target.value))} style={{ width: '100%' }} />
        </label>
        <label style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <input type="checkbox" checked={fix} onChange={(e) => setFix(e.target.checked)} /> Low-Mach velocity reconstruction
        </label>
      </div>
      <div style={{ display: 'flex', gap: 8, marginTop: 8, flexWrap: 'wrap' }}>
        <button style={btn} onClick={() => setPlaying((p) => !p)}>{playing ? 'Pause' : 'Play'}</button>
        <button style={btn} onClick={() => { emit(); for (let i = 0; i < 10; i++) advance(); draw(); setRead({ pulses: countRef.current, tracer: tracerRef.current }) }}>Step</button>
        <button style={btn} onClick={() => { reset(); draw() }}>Reset</button>
      </div>
      <div style={{ fontFamily: 'monospace', fontSize: 13, marginTop: 8, lineHeight: 1.6 }}>
        a/u = {(1 / mach).toFixed(0)} | f = {f.toFixed(4)} | p* - p_mean = <b style={{ color: dp > 1.5 ? '#f87171' : '#4ade80' }}>{dp.toFixed(2)}</b> rho u^2 | pulses emitted = {read.pulses}
      </div>
    </div>
  )
}
