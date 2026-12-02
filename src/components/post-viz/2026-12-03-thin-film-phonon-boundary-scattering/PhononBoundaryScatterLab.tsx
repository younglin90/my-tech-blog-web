'use client'

import { useEffect, useRef, useState } from 'react'

const W = 680
const H = 400
const MFP_NM = 41.8
const NP = 70
const BOX = { x0: 20, y0: 40, w: 400, h: 300 }
const PLOT = { x0: 470, y0: 50, w: 190, h: 260 }

type P = { x: number; z: number; ux: number; uz: number; left: number; trail: number[] }

const chen = (r: number) => (0.75 * r) / (0.75 * r + 1)

function isoDir() {
  const mu = 2 * Math.random() - 1
  const ph = 2 * Math.PI * Math.random()
  return { ux: Math.sqrt(1 - mu * mu) * Math.cos(ph), uz: mu }
}

export function PhononBoundaryScatterLab() {
  const cvRef = useRef<HTMLCanvasElement>(null)
  const [logR, setLogR] = useState(0)
  const [walls, setWalls] = useState(true)
  const [playing, setPlaying] = useState(true)
  const [stats, setStats] = useState({ wallFrac: 0, flights: 0 })
  const ps = useRef<P[]>([])
  const cnt = useRef({ wall: 0, bulk: 0 })
  const r = Math.pow(10, logR)

  const reset = () => {
    const arr: P[] = []
    for (let i = 0; i < NP; i++) {
      const d = isoDir()
      arr.push({ x: Math.random() * 4, z: Math.random() * r, ux: d.ux, uz: d.uz, left: -Math.log(Math.random()), trail: [] })
    }
    ps.current = arr
    cnt.current = { wall: 0, bulk: 0 }
    setStats({ wallFrac: 0, flights: 0 })
  }

  useEffect(reset, [logR, walls]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const cv = cvRef.current
    if (!cv) return
    const ctx = cv.getContext('2d')!
    let raf = 0
    let frame = 0
    const viewH = Math.max(r, 1.2) // display window in mfp units (vertical)
    const sc = BOX.h / viewH
    const viewW = BOX.w / sc
    const ds = Math.max(r, 1) * 0.012

    const tick = () => {
      if (playing) {
        for (const p of ps.current) {
          let step = ds
          while (step > 0) {
            const s = Math.min(step, p.left)
            let nz = p.z + p.uz * s
            if (walls && (nz < 0 || nz > r)) {
              // hit wall: diffuse re-emission, flight cut short
              const zw = nz < 0 ? 0 : r
              const sw = (zw - p.z) / p.uz
              p.x += p.ux * sw
              p.z = zw
              const mu = Math.sqrt(Math.random())
              const ph = 2 * Math.PI * Math.random()
              p.uz = zw === 0 ? mu : -mu
              p.ux = Math.sqrt(1 - mu * mu) * Math.cos(ph)
              p.left = -Math.log(Math.random())
              cnt.current.wall++
              step -= sw
              p.trail.push(1)
              continue
            }
            p.x += p.ux * s
            p.z = walls ? nz : ((nz % viewH) + viewH) % viewH
            step -= s
            p.left -= s
            if (p.left <= 1e-12) {
              const d = isoDir()
              p.ux = d.ux; p.uz = d.uz
              p.left = -Math.log(Math.random())
              cnt.current.bulk++
              p.trail.push(0)
            }
          }
          p.x = ((p.x % viewW) + viewW) % viewW
          if (p.trail.length > 0) p.trail = p.trail.slice(-1)
        }
        frame++
        if (frame % 12 === 0) {
          const t = cnt.current.wall + cnt.current.bulk
          setStats({ wallFrac: t ? cnt.current.wall / t : 0, flights: t })
        }
      }
      // draw
      ctx.fillStyle = '#0b1220'
      ctx.fillRect(0, 0, W, H)
      ctx.fillStyle = '#e2e8f0'
      ctx.font = '13px sans-serif'
      ctx.fillText(walls ? `Film: L = ${r.toFixed(2)} λ  (${(r * MFP_NM).toFixed(0)} nm for Si, λ = 41.8 nm)` : 'Bulk: no walls', BOX.x0, 24)
      const fy = BOX.y0 + BOX.h - Math.min(r, viewH) * sc
      ctx.fillStyle = '#111c33'
      ctx.fillRect(BOX.x0, walls ? fy : BOX.y0, BOX.w, walls ? r * sc : BOX.h)
      if (walls) {
        ctx.fillStyle = '#f59e0b'
        ctx.fillRect(BOX.x0, fy - 4, BOX.w, 4)
        ctx.fillRect(BOX.x0, BOX.y0 + BOX.h, BOX.w, 4)
      }
      // mfp scale bar
      ctx.strokeStyle = '#94a3b8'
      ctx.beginPath(); ctx.moveTo(BOX.x0 + 6, BOX.y0 + BOX.h + 22); ctx.lineTo(BOX.x0 + 6 + sc, BOX.y0 + BOX.h + 22); ctx.stroke()
      ctx.fillStyle = '#94a3b8'
      ctx.fillText('1 λ (bulk mean free path)', BOX.x0 + 12 + Math.min(sc, 300), BOX.y0 + BOX.h + 26)
      for (const p of ps.current) {
        const px = BOX.x0 + p.x * sc
        const py = BOX.y0 + BOX.h - p.z * sc
        if (py < BOX.y0 - 2) continue
        const last = p.trail[0]
        ctx.fillStyle = last === 1 ? '#f87171' : last === 0 ? '#60a5fa' : '#cbd5e1'
        ctx.beginPath(); ctx.arc(px, py, 3, 0, 2 * Math.PI); ctx.fill()
        ctx.strokeStyle = 'rgba(203,213,225,0.35)'
        ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(px - p.ux * 12, py + p.uz * 12); ctx.stroke()
      }
      // plot k/kb vs L/λ (log x)
      const X = (lr: number) => PLOT.x0 + ((lr + 1) / 2.5) * PLOT.w
      const Y = (k: number) => PLOT.y0 + PLOT.h - k * PLOT.h
      ctx.strokeStyle = '#475569'
      ctx.strokeRect(PLOT.x0, PLOT.y0, PLOT.w, PLOT.h)
      ctx.fillStyle = '#94a3b8'
      ctx.font = '11px sans-serif'
      for (const t of [0.1, 1, 10]) ctx.fillText(String(t), X(Math.log10(t)) - 6, PLOT.y0 + PLOT.h + 14)
      for (const k of [0, 0.5, 1]) ctx.fillText(k.toFixed(1), PLOT.x0 - 22, Y(k) + 4)
      ctx.fillText('L / λ', PLOT.x0 + PLOT.w / 2 - 12, PLOT.y0 + PLOT.h + 28)
      ctx.fillText('k_film / k_bulk', PLOT.x0, PLOT.y0 - 8)
      ctx.strokeStyle = '#34d399'
      ctx.lineWidth = 2
      ctx.beginPath()
      for (let i = 0; i <= 100; i++) {
        const lr = -1 + 2.5 * (i / 100)
        const xx = X(lr), yy = Y(chen(Math.pow(10, lr)))
        if (i) ctx.lineTo(xx, yy); else ctx.moveTo(xx, yy)
      }
      ctx.stroke()
      ctx.lineWidth = 1
      const kNow = walls ? chen(r) : 1
      ctx.fillStyle = '#fbbf24'
      ctx.beginPath(); ctx.arc(X(logR), Y(kNow), 5, 0, 2 * Math.PI); ctx.fill()
      ctx.fillStyle = '#e2e8f0'
      ctx.font = '12px sans-serif'
      ctx.fillText(`k/k_bulk = ${kNow.toFixed(3)}`, PLOT.x0 + 6, PLOT.y0 + PLOT.h + 50)
      ctx.fillStyle = '#60a5fa'; ctx.fillText('● phonon–phonon scatter', PLOT.x0 - 10, PLOT.y0 + PLOT.h + 70)
      ctx.fillStyle = '#f87171'; ctx.fillText('● cut by wall', PLOT.x0 - 10, PLOT.y0 + PLOT.h + 86)
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [playing, logR, walls, r])

  return (
    <div style={{ border: '1px solid #334155', borderRadius: 12, padding: 12, margin: '1.5rem 0', background: '#0b1220', color: '#e2e8f0' }}>
      <canvas ref={cvRef} width={W} height={H} style={{ width: '100%', height: 'auto', display: 'block', borderRadius: 8 }} />
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(180px,1fr))', gap: 10, marginTop: 10, fontSize: 14 }}>
        <label>
          Film thickness L/λ = {r.toFixed(2)} ({(r * MFP_NM).toFixed(0)} nm)
          <input type="range" min={-1} max={1.5} step={0.05} value={logR} onChange={(e) => setLogR(Number(e.target.value))} style={{ width: '100%' }} />
        </label>
        <div>
          Flights ended by a wall: <b style={{ color: '#f87171' }}>{(100 * stats.wallFrac).toFixed(1)}%</b>
          <br />
          Matthiessen 1/λ_eff = 1/λ + 4/(3L): λ_eff/λ = <b style={{ color: '#34d399' }}>{(walls ? chen(r) : 1).toFixed(3)}</b>
        </div>
      </div>
      <div style={{ display: 'flex', gap: 8, marginTop: 8, flexWrap: 'wrap', alignItems: 'center' }}>
        <button onClick={() => setPlaying((v) => !v)}>{playing ? 'Pause' : 'Play'}</button>
        <button onClick={() => setWalls((v) => !v)}>{walls ? 'Remove walls (bulk)' : 'Add walls (film)'}</button>
        <button onClick={reset}>Reset</button>
        <span style={{ fontSize: 13, color: '#94a3b8' }}>{stats.flights} flights counted</span>
      </div>
    </div>
  )
}
