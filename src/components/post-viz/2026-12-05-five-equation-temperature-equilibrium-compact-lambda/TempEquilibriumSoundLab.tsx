'use client'

import { useEffect, useRef, useState } from 'react'

const W = 680
const H = 440
const GAM = [1.4, 2.35]
const PINF = [0, 1e9]
const CV = [718, 2472]
const T0 = 300

function mix(aAir: number, p: number) {
  const a = [aAir, 1 - aAir]
  const nu = [0, 1].map((k) => ((GAM[k] - 1) * CV[k] * T0) / (p + PINF[k]))
  const rk = nu.map((v) => 1 / v)
  const rho = a[0] * rk[0] + a[1] * rk[1]
  const Y = [a[0] * rk[0] / rho, a[1] * rk[1] / rho]
  const rc2 = [0, 1].map((k) => GAM[k] * (p + PINF[k]))
  const cF = Math.sqrt((a[0] * rc2[0] + a[1] * rc2[1]) / rho)
  const sInv = a[0] / rc2[0] + a[1] / rc2[1]
  const cW = Math.sqrt(1 / (rho * sInv))
  const lamS = rc2.map((v) => 1 / (v * sInv))
  const kTk = [0, 1].map((k) => 1 / (p + PINF[k]))
  const kT = a[0] * kTk[0] + a[1] * kTk[1]
  const b = 1 / T0
  const Cp = Y[0] * GAM[0] * CV[0] + Y[1] * GAM[1] * CV[1]
  const nuM = 1 / rho
  const den = kT * Cp - T0 * nuM * b * b
  const lam = kTk.map((v) => (v * Cp - T0 * nuM * b * b) / den)
  const cPT = Math.sqrt(1 / (rho * (kT - (T0 * b * b) / (rho * Cp))))
  return { rho, cF, cW, cPT, lamS, lam }
}

const AX = { x0: 56, x1: 330, y0: 40, y1: 390 }
const xOf = (la: number) => AX.x0 + ((la + 4) / 4) * (AX.x1 - AX.x0)
const yOf = (c: number) => AX.y1 - ((Math.log10(c) - 1) / (Math.log10(2000) - 1)) * (AX.y1 - AX.y0)

function tempColor(dT: number) {
  const s = Math.max(0, Math.min(1, dT / 3))
  const r = Math.round(120 + 135 * s), g = Math.round(200 - 120 * s), bl = Math.round(255 - 200 * s)
  return `rgb(${r},${g},${bl})`
}

export function TempEquilibriumSoundLab() {
  const cvRef = useRef<HTMLCanvasElement>(null)
  const [logA, setLogA] = useState(-2)
  const [pBar, setPBar] = useState(1)
  const [playing, setPlaying] = useState(true)
  const st = useRef({ logA: -2, pBar: 1, playing: true, ph: 0 })
  st.current.logA = logA
  st.current.pBar = pBar
  st.current.playing = playing

  useEffect(() => {
    let raf = 0
    const draw = () => {
      const cv = cvRef.current
      const ctx = cv?.getContext('2d')
      const S = st.current
      if (S.playing) S.ph += 0.05
      if (ctx) {
        const p = S.pBar * 1e5
        const aAir = Math.min(0.999, Math.pow(10, S.logA))
        ctx.fillStyle = '#0b1220'
        ctx.fillRect(0, 0, W, H)
        // axes
        ctx.strokeStyle = '#475569'
        ctx.lineWidth = 1
        ctx.strokeRect(AX.x0, AX.y0, AX.x1 - AX.x0, AX.y1 - AX.y0)
        ctx.fillStyle = '#94a3b8'
        ctx.font = '11px sans-serif'
        ctx.textAlign = 'center'
        for (let e = -4; e <= 0; e++) { ctx.fillText(`1e${e}`, xOf(e), AX.y1 + 14) }
        ctx.fillText('air volume fraction α_air (log)', (AX.x0 + AX.x1) / 2, AX.y1 + 30)
        ctx.textAlign = 'right'
        for (const c of [10, 30, 100, 300, 1000]) {
          ctx.fillText(String(c), AX.x0 - 4, yOf(c) + 4)
          ctx.strokeStyle = '#1e293b'
          ctx.beginPath(); ctx.moveTo(AX.x0, yOf(c)); ctx.lineTo(AX.x1, yOf(c)); ctx.stroke()
        }
        ctx.save(); ctx.translate(16, (AX.y0 + AX.y1) / 2); ctx.rotate(-Math.PI / 2); ctx.textAlign = 'center'
        ctx.fillText('mixture sound speed c (m/s)', 0, 0); ctx.restore()
        const curves: [string, 'cF' | 'cW' | 'cPT'][] = [['#94a3b8', 'cF'], ['#fbbf24', 'cW'], ['#22d3ee', 'cPT']]
        for (const [col, key] of curves) {
          ctx.strokeStyle = col; ctx.lineWidth = 2; ctx.beginPath()
          for (let i = 0; i <= 200; i++) {
            const la = -4 + (i / 200) * (Math.log10(0.999) + 4)
            const m = mix(Math.pow(10, la), p)
            const y = Math.max(AX.y0, Math.min(AX.y1, yOf(m[key])))
            if (i === 0) ctx.moveTo(xOf(la), y); else ctx.lineTo(xOf(la), y)
          }
          ctx.stroke()
        }
        const m = mix(aAir, p)
        ctx.strokeStyle = '#f472b6'; ctx.setLineDash([4, 4])
        ctx.beginPath(); ctx.moveTo(xOf(Math.log10(aAir)), AX.y0); ctx.lineTo(xOf(Math.log10(aAir)), AX.y1); ctx.stroke()
        ctx.setLineDash([])
        for (const [col, v] of [['#fbbf24', m.cW], ['#22d3ee', m.cPT]] as [string, number][]) {
          ctx.fillStyle = col; ctx.beginPath(); ctx.arc(xOf(Math.log10(aAir)), yOf(v), 5, 0, 7); ctx.fill()
        }
        ctx.textAlign = 'left'; ctx.font = '12px sans-serif'
        ctx.fillStyle = '#94a3b8'; ctx.fillText('frozen (no exchange)', AX.x0 + 8, AX.y0 + 16)
        ctx.fillStyle = '#fbbf24'; ctx.fillText('Wood: p-equilibrium, isentropic', AX.x0 + 8, AX.y0 + 32)
        ctx.fillStyle = '#22d3ee'; ctx.fillText('p-T equilibrium, eq.(54)', AX.x0 + 8, AX.y0 + 48)

        // two parcels under the same acoustic pressure oscillation
        const dpRel = Math.sin(S.ph)
        const sW = 1 / (m.rho * m.cW * m.cW), sP = 1 / (m.rho * m.cPT * m.cPT)
        const gain = 0.15 / sW // isentropic parcel peak strain drawn as 15 %
        const boxes = [
          { x: 370, name: 'isentropic (Wood)', s: sW, lamA: m.lamS[0], dT: 3 * Math.max(0, dpRel), col: '#fbbf24' },
          { x: 530, name: 'p-T equilibrium', s: sP, lamA: m.lam[0], dT: 0, col: '#22d3ee' },
        ]
        for (const bx of boxes) {
          const bw = 120, top0 = 120, bot = 360
          const h0 = bot - top0
          const strain = gain * bx.s * dpRel
          const h = h0 * (1 - strain)
          const top = bot - h
          ctx.fillStyle = '#1d4ed8'
          ctx.fillRect(bx.x, top, bw, h)
          ctx.fillStyle = '#64748b'
          ctx.fillRect(bx.x - 6, top - 10, bw + 12, 10)
          ctx.strokeStyle = '#475569'; ctx.strokeRect(bx.x, 30, bw, bot - 30)
          // bubble: alpha' = alpha (1 - (lambda-1) dV/V), sqrt display scale keeps small alpha visible
          const aNow = Math.max(0, aAir * (1 - (bx.lamA - 1) * strain))
          const aDisp = Math.min(0.85, Math.sqrt(aNow)) * (bw * h)
          const rB = Math.sqrt(aDisp / Math.PI)
          ctx.fillStyle = tempColor(bx.dT)
          ctx.beginPath(); ctx.arc(bx.x + bw / 2, top + h / 2, Math.min(rB, bw / 2 - 2, h / 2 - 2), 0, 7); ctx.fill()
          ctx.fillStyle = bx.col; ctx.textAlign = 'center'; ctx.font = '12px sans-serif'
          ctx.fillText(bx.name, bx.x + bw / 2, 16)
          ctx.fillStyle = '#e2e8f0'
          ctx.fillText(`ΔV/V ∝ ${(bx.s / sW).toFixed(2)}×`, bx.x + bw / 2, 382)
          ctx.fillText(`λ_air = ${bx.lamA.toFixed(1)}`, bx.x + bw / 2, 398)
          ctx.fillText(`air ΔT ≈ ${bx === boxes[0] ? (T0 * (0.4 / 1.4) * 0.01).toFixed(2) : '0.00'} K / 1%p`, bx.x + bw / 2, 414)
        }
        ctx.fillStyle = '#94a3b8'; ctx.font = '11px sans-serif'; ctx.textAlign = 'center'
        ctx.fillText('same pressure wave, bubble color = air temperature', 530, 432)
      }
      raf = requestAnimationFrame(draw)
    }
    raf = requestAnimationFrame(draw)
    return () => cancelAnimationFrame(raf)
  }, [])

  const aAir = Math.min(0.999, Math.pow(10, logA))
  const m = mix(aAir, pBar * 1e5)
  return (
    <div style={{ border: '1px solid #334155', borderRadius: 12, padding: 12, margin: '1.5rem 0', background: '#0b1220', color: '#e2e8f0' }}>
      <canvas ref={cvRef} width={W} height={H} style={{ width: '100%', height: 'auto', display: 'block', borderRadius: 8 }} />
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(180px,1fr))', gap: 10, marginTop: 10, fontSize: 14 }}>
        <label>
          α_air: {aAir < 0.01 ? aAir.toExponential(1) : aAir.toFixed(3)}
          <input type="range" min={-4} max={Math.log10(0.999)} step={0.01} value={logA} onChange={(e) => setLogA(Number(e.target.value))} style={{ width: '100%' }} />
        </label>
        <label>
          Pressure p: {pBar} bar
          <input type="range" min={1} max={50} step={1} value={pBar} onChange={(e) => setPBar(Number(e.target.value))} style={{ width: '100%' }} />
        </label>
        <button onClick={() => setPlaying(!playing)} style={{ padding: '6px 10px', borderRadius: 6, background: '#1e293b', color: '#e2e8f0', border: '1px solid #475569' }}>
          {playing ? 'Pause' : 'Play'}
        </button>
      </div>
      <div style={{ fontFamily: 'monospace', fontSize: 13, marginTop: 8, lineHeight: 1.6 }}>
        c_frozen = {m.cF.toFixed(1)} m/s · <span style={{ color: '#fbbf24' }}>c_Wood = {m.cW.toFixed(2)}</span> · <span style={{ color: '#22d3ee' }}>c_PT = {m.cPT.toFixed(2)}</span> · c_PT/c_Wood = {(m.cPT / m.cW).toFixed(3)}
        <br />
        λ_air: isentropic {m.lamS[0].toFixed(3)} → PT {m.lam[0].toFixed(3)} · λ_water(PT) = {m.lam[1].toExponential(2)}
      </div>
    </div>
  )
}
