'use client'

import { useEffect, useRef, useState } from 'react'

const W = 680
const H = 430
const G = 16 // 16 x 16 voxel grid
type Kind = 'random' | 'row-major' | 'morton' | 'hilbert'
const KINDS: Kind[] = ['random', 'row-major', 'morton', 'hilbert']

function mortonKey(i: number, j: number) {
  let k = 0
  for (let b = 0; b < 8; b++) k |= (((i >> b) & 1) << (2 * b + 1)) | (((j >> b) & 1) << (2 * b))
  return k
}
function hilbertKey(i: number, j: number, n: number) {
  let x = i, y = j, d = 0
  for (let s = n >> 1; s > 0; s >>= 1) {
    const rx = x & s ? 1 : 0, ry = y & s ? 1 : 0
    d += s * s * ((3 * rx) ^ ry)
    if (ry === 0) {
      if (rx === 1) { x = n - 1 - x; y = n - 1 - y }
      const t = x; x = y; y = t
    }
  }
  return d
}
function rng(seed: number) {
  return () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t ^= t + Math.imul(t ^ (t >>> 7), 61 | t); return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
}

// fluid cells of a 16x16 box minus a circle; returns memory order -> (i,j) and (i,j) -> memory index
function build(kind: Kind) {
  const cells: [number, number][] = []
  for (let i = 0; i < G; i++) for (let j = 0; j < G; j++) if ((i - 7.5) ** 2 + (j - 7.5) ** 2 > 3.4 ** 2) cells.push([i, j])
  const r = rng(7)
  const keyed = cells.map(([i, j]) => ({ i, j, k: kind === 'random' ? r() : kind === 'row-major' ? i * G + j : kind === 'morton' ? mortonKey(i, j) : hilbertKey(i, j, G) }))
  keyed.sort((a, b) => a.k - b.k)
  const idx = new Int32Array(G * G).fill(-1)
  keyed.forEach((c, m) => { idx[c.i * G + c.j] = m })
  return { order: keyed.map((c) => [c.i, c.j] as [number, number]), idx }
}

export function MemoryOrderCurveLab() {
  const cvRef = useRef<HTMLCanvasElement>(null)
  const [kind, setKind] = useState<Kind>('hilbert')
  const [win, setWin] = useState(24)
  const [playing, setPlaying] = useState(true)
  const [readout, setReadout] = useState({ cur: 0, hit: 0, tot: 0 })
  const st = useRef({ cur: 0, hit: 0, tot: 0, acc: 0, frame: 0 })
  const data = useRef(build('hilbert'))

  const reset = (k: Kind = kind) => { data.current = build(k); st.current = { cur: 0, hit: 0, tot: 0, acc: 0, frame: 0 }; setReadout({ cur: 0, hit: 0, tot: 0 }) }

  // advance cursor by one cell in memory; count neighbours already inside the window behind it
  const advance = () => {
    const s = st.current, { order, idx } = data.current
    if (s.cur >= order.length - 1) return false
    s.cur++
    const [i, j] = order[s.cur]
    for (const [di, dj] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
      const a = i + di, b = j + dj
      if (a < 0 || b < 0 || a >= G || b >= G) continue
      const m = idx[a * G + b]
      if (m < 0 || m > s.cur) continue // only faces whose other cell was visited (owner side)
      s.tot++
      if (s.cur - m <= win) s.hit++
    }
    return true
  }

  const draw = () => {
    const cv = cvRef.current; if (!cv) return
    const g = cv.getContext('2d'); if (!g) return
    const s = st.current, { order, idx } = data.current
    g.fillStyle = '#0b1220'; g.fillRect(0, 0, W, H)
    const cs = 22, x0 = 20, y0 = 40
    const cx = (j: number) => x0 + j * cs + cs / 2, cy = (i: number) => y0 + i * cs + cs / 2
    // cells
    for (let i = 0; i < G; i++) for (let j = 0; j < G; j++) {
      const m = idx[i * G + j]
      if (m < 0) { g.fillStyle = '#1f2937'; g.fillRect(x0 + j * cs, y0 + i * cs, cs - 1, cs - 1); continue }
      const inWin = m <= s.cur && s.cur - m <= win
      g.fillStyle = m === s.cur ? '#facc15' : inWin ? '#1d4ed8' : m < s.cur ? '#334155' : '#172033'
      g.fillRect(x0 + j * cs, y0 + i * cs, cs - 1, cs - 1)
    }
    // memory curve
    g.strokeStyle = 'rgba(148,163,184,0.55)'; g.lineWidth = 1; g.beginPath()
    order.forEach(([i, j], m) => (m ? g.lineTo(cx(j), cy(i)) : g.moveTo(cx(j), cy(i))))
    g.stroke()
    // neighbour links of the cursor
    const [ci, cj] = order[s.cur]
    for (const [di, dj] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
      const a = ci + di, b = cj + dj
      if (a < 0 || b < 0 || a >= G || b >= G) continue
      const m = idx[a * G + b]; if (m < 0) continue
      const gap = Math.abs(s.cur - m)
      g.strokeStyle = gap <= win ? '#4ade80' : '#f87171'; g.lineWidth = 3
      g.beginPath(); g.moveTo(cx(cj), cy(ci)); g.lineTo(cx(b), cy(a)); g.stroke()
      g.fillStyle = '#e2e8f0'; g.font = '10px monospace'; g.fillText(String(gap), cx(b) - 6, cy(a) + 4)
    }
    g.fillStyle = '#e2e8f0'; g.font = '13px monospace'
    g.fillText(`cell numbering: ${kind}   (16x16 voxels, circle = solid)`, x0, 24)
    // right panel: memory strip
    const px = 390, pw = 270
    g.fillText('memory (cell index →)', px, 60)
    const n = order.length, bw = pw / n
    for (let m = 0; m < n; m++) {
      const inWin = m <= s.cur && s.cur - m <= win
      g.fillStyle = m === s.cur ? '#facc15' : inWin ? '#1d4ed8' : '#1e293b'
      g.fillRect(px + m * bw, 70, Math.max(bw, 1), 26)
    }
    g.fillStyle = '#94a3b8'; g.font = '11px monospace'
    g.fillText('0', px, 110); g.fillText(String(n - 1), px + pw - 20, 110)
    g.fillText(`blue = last ${win} cells (≈ what cache still holds)`, px, 128)
    // gap of each neighbour as bars
    g.fillStyle = '#e2e8f0'; g.font = '13px monospace'
    g.fillText('index gap to the 4 neighbours', px, 165)
    const gaps: number[] = []
    for (const [di, dj] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
      const a = ci + di, b = cj + dj
      if (a < 0 || b < 0 || a >= G || b >= G) continue
      const m = idx[a * G + b]; if (m >= 0) gaps.push(Math.abs(s.cur - m))
    }
    const gmax = n
    gaps.forEach((gp, k) => {
      const y = 180 + k * 24, len = (Math.log10(gp + 1) / Math.log10(gmax + 1)) * pw
      g.fillStyle = gp <= win ? '#4ade80' : '#f87171'; g.fillRect(px, y, len, 16)
      g.fillStyle = '#e2e8f0'; g.font = '11px monospace'; g.fillText(String(gp), px + len + 4, y + 12)
    })
    g.fillStyle = '#94a3b8'; g.fillText('(log scale; green = inside window)', px, 284)
    const rate = s.tot ? s.hit / s.tot : 0
    g.fillStyle = '#e2e8f0'; g.font = '14px monospace'
    g.fillText(`cursor  ${s.cur} / ${n - 1}`, px, 320)
    g.fillText(`faces seen        ${s.tot}`, px, 345)
    g.fillStyle = rate > 0.8 ? '#4ade80' : rate > 0.5 ? '#facc15' : '#f87171'
    g.fillText(`neighbour in window ${(rate * 100).toFixed(1)}%`, px, 370)
  }

  useEffect(() => {
    let raf = 0
    const loop = () => {
      const s = st.current
      if (playing) {
        s.acc += 0.25
        while (s.acc >= 1) { s.acc--; if (!advance()) { setPlaying(false); break } }
        if (++s.frame % 12 === 0) setReadout({ cur: s.cur, hit: s.hit, tot: s.tot })
      }
      draw()
      raf = requestAnimationFrame(loop)
    }
    raf = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(raf)
  })

  const btn = { whiteSpace: 'nowrap' as const, padding: '6px 10px', borderRadius: 6, background: '#1e293b', color: '#e2e8f0', border: '1px solid #475569' }
  return (
    <div style={{ border: '1px solid #334155', borderRadius: 12, padding: 12, margin: '1.5rem 0', background: '#0b1220', color: '#e2e8f0' }}>
      <canvas ref={cvRef} width={W} height={H} style={{ width: '100%', height: 'auto', display: 'block', borderRadius: 8 }} />
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(170px,1fr))', gap: 10, marginTop: 10, fontSize: 14 }}>
        <label>
          numbering
          <select value={kind} onChange={(e) => { const k = e.target.value as Kind; setKind(k); reset(k); setPlaying(true) }} style={{ width: '100%', background: '#1e293b', color: '#e2e8f0', border: '1px solid #475569', borderRadius: 6, padding: 4 }}>
            {KINDS.map((k) => <option key={k} value={k}>{k}</option>)}
          </select>
        </label>
        <label>
          window (cells kept): {win}
          <input type="range" min={4} max={64} step={2} value={win} onChange={(e) => { setWin(Number(e.target.value)); reset() }} style={{ width: '100%' }} />
        </label>
        <div style={{ display: 'flex', gap: 6, alignItems: 'end' }}>
          <button style={btn} onClick={() => { if (st.current.cur >= data.current.order.length - 1) reset(); setPlaying(!playing) }}>{playing ? 'Pause' : 'Play'}</button>
          <button style={btn} onClick={() => { setPlaying(false); advance(); const s = st.current; setReadout({ cur: s.cur, hit: s.hit, tot: s.tot }) }}>Step</button>
          <button style={btn} onClick={() => { setPlaying(false); reset() }}>Reset</button>
        </div>
      </div>
      <div style={{ fontSize: 13, color: '#94a3b8', marginTop: 6 }}>
        {readout.tot > 0 ? `${readout.hit}/${readout.tot} faces found their neighbour still in the window` : 'press Play'}
      </div>
    </div>
  )
}
