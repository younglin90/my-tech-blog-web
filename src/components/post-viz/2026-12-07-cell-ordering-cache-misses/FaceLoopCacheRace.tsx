'use client'

import { useEffect, useRef, useState } from 'react'

const W = 680
const H = 520
const LINE = 8 // cells per 64-byte cache line
const CACHES = [4, 8, 16, 32, 64, 128]
const SIZES = [64, 128, 256]
type Kind = 'random' | 'row-major' | 'morton' | 'hilbert'
const KINDS: Kind[] = ['random', 'row-major', 'morton', 'hilbert']
const COL: Record<'L' | 'R', string> = { L: '#f59e0b', R: '#38bdf8' }

function mortonKey(i: number, j: number) {
  let k = 0
  for (let b = 0; b < 10; b++) k += (((i >> b) & 1) * 2 + ((j >> b) & 1)) * 4 ** b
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

// same pipeline as the Python: voxel cells -> numbering -> owner-sorted face list
function buildMesh(N: number, kind: Kind) {
  const ci: number[] = [], cj: number[] = []
  for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) if ((i - N / 2) ** 2 + (j - N / 2) ** 2 > (N / 5) ** 2) { ci.push(i); cj.push(j) }
  const nc = ci.length, r = rng(7)
  const key = new Float64Array(nc)
  for (let c = 0; c < nc; c++) key[c] = kind === 'random' ? r() : kind === 'row-major' ? ci[c] * N + cj[c] : kind === 'morton' ? mortonKey(ci[c], cj[c]) : hilbertKey(ci[c], cj[c], N)
  const perm = Array.from({ length: nc }, (_, c) => c).sort((a, b) => key[a] - key[b])
  const idx = new Int32Array(N * N).fill(-1)
  const pix = new Int32Array(nc) // memory index -> pixel
  perm.forEach((c, m) => { idx[ci[c] * N + cj[c]] = m; pix[m] = ci[c] * N + cj[c] })
  const f: [number, number][] = []
  for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
    const a = idx[i * N + j]; if (a < 0) continue
    if (i + 1 < N && idx[(i + 1) * N + j] >= 0) { const b = idx[(i + 1) * N + j]; f.push([Math.min(a, b), Math.max(a, b)]) }
    if (j + 1 < N && idx[i * N + j + 1] >= 0) { const b = idx[i * N + j + 1]; f.push([Math.min(a, b), Math.max(a, b)]) }
  }
  f.sort((p, q) => p[0] - q[0] || p[1] - q[1])
  const faces = new Int32Array(f.length * 2)
  f.forEach(([o, n], k) => { faces[2 * k] = o; faces[2 * k + 1] = n })
  return { nc, nf: f.length, faces, pix }
}

type Run = { mesh: ReturnType<typeof buildMesh>; cache: Map<number, true>; miss: number; k: number; touched: Uint8Array; flash: Int32Array; hist: [number, number][] }

function newRun(N: number, kind: Kind): Run {
  const mesh = buildMesh(N, kind)
  return { mesh, cache: new Map(), miss: 0, k: 0, touched: new Uint8Array(mesh.nc), flash: new Int32Array(mesh.nc).fill(-99), hist: [[0, 0]] }
}

// LRU access exactly like lru_misses() in the Python
function access(r: Run, c: number, lines: number, frame: number) {
  const line = Math.floor(c / LINE)
  r.touched[c] = 1
  if (r.cache.has(line)) { r.cache.delete(line); r.cache.set(line, true); return }
  r.miss++; r.flash[c] = frame
  r.cache.set(line, true)
  if (r.cache.size > lines) r.cache.delete(r.cache.keys().next().value as number)
}

export function FaceLoopCacheRace() {
  const cvRef = useRef<HTMLCanvasElement>(null)
  const [nIdx, setNIdx] = useState(1)
  const [cIdx, setCIdx] = useState(1)
  const [kl, setKl] = useState<Kind>('row-major')
  const [kr, setKr] = useState<Kind>('hilbert')
  const [speed, setSpeed] = useState(300)
  const [playing, setPlaying] = useState(false)
  const [, setTick] = useState(0)
  const N = SIZES[nIdx], lines = CACHES[cIdx]
  const sim = useRef<{ L: Run; R: Run; frame: number } | null>(null)
  if (!sim.current) sim.current = { L: newRun(128, 'row-major'), R: newRun(128, 'hilbert'), frame: 0 }

  const reset = (n = N, a = kl, b = kr) => { sim.current = { L: newRun(n, a), R: newRun(n, b), frame: 0 }; setTick((t) => t + 1) }

  const stepFaces = (count: number) => {
    const s = sim.current!; s.frame++
    let busy = false
    for (const r of [s.L, s.R]) {
      const { faces, nf } = r.mesh
      const end = Math.min(nf, r.k + count)
      for (; r.k < end; r.k++) { access(r, faces[2 * r.k], lines, s.frame); access(r, faces[2 * r.k + 1], lines, s.frame) }
      r.hist.push([r.k / nf, r.k ? r.miss / r.k : 0])
      if (r.k < nf) busy = true
    }
    return busy
  }

  const draw = () => {
    const cv = cvRef.current; if (!cv) return
    const g = cv.getContext('2d'); if (!g) return
    const s = sim.current!
    g.fillStyle = '#0b1220'; g.fillRect(0, 0, W, H)
    const panel = (r: Run, label: string, side: 'L' | 'R', x0: number) => {
      const size = 256, img = g.createImageData(N, N), d = img.data
      for (let p = 0; p < N * N; p++) { d[4 * p] = 31; d[4 * p + 1] = 41; d[4 * p + 2] = 55; d[4 * p + 3] = 255 }
      const { pix, nc } = r.mesh
      for (let m = 0; m < nc; m++) {
        const p = pix[m]
        let c = [23, 32, 51]
        if (r.touched[m]) c = [71, 85, 105]
        if (r.cache.has(Math.floor(m / LINE))) c = [37, 99, 235]
        if (s.frame - r.flash[m] < 3) c = [248, 113, 113]
        d[4 * p] = c[0]; d[4 * p + 1] = c[1]; d[4 * p + 2] = c[2]
      }
      const off = document.createElement('canvas'); off.width = N; off.height = N
      off.getContext('2d')!.putImageData(img, 0, 0)
      g.imageSmoothingEnabled = false
      g.drawImage(off, x0, 34, size, size)
      g.strokeStyle = COL[side]; g.lineWidth = 2; g.strokeRect(x0 - 1, 33, size + 2, size + 2)
      const mpf = r.k ? r.miss / r.k : 0, ideal = nc / LINE / r.mesh.nf
      g.fillStyle = COL[side]; g.font = 'bold 13px monospace'; g.fillText(label, x0, 24)
      g.fillStyle = '#e2e8f0'; g.font = '13px monospace'
      g.fillText(`faces ${r.k}/${r.mesh.nf}`, x0, 308)
      g.fillText(`misses ${r.miss}`, x0, 326)
      g.fillText(`miss/face ${mpf.toFixed(3)}  (×${(mpf / ideal || 0).toFixed(2)} ideal)`, x0, 344)
    }
    panel(s.L, kl, 'L', 40)
    panel(s.R, kr, 'R', 380)
    // history plot
    const hx = 60, hy = 372, hw = 590, hh = 110
    const yMax = Math.max(0.15, ...[s.L, s.R].map((r) => Math.min(1.2, r.k ? r.miss / r.k : 0))) * 1.1
    g.strokeStyle = '#334155'; g.lineWidth = 1; g.strokeRect(hx, hy, hw, hh)
    const X = (t: number) => hx + t * hw, Y = (v: number) => hy + hh - (Math.min(v, yMax) / yMax) * hh
    const ideal = s.L.mesh.nc / LINE / s.L.mesh.nf
    g.strokeStyle = '#4ade80'; g.setLineDash([4, 4]); g.beginPath(); g.moveTo(hx, Y(ideal)); g.lineTo(hx + hw, Y(ideal)); g.stroke(); g.setLineDash([])
    for (const [r, side] of [[s.L, 'L'], [s.R, 'R']] as [Run, 'L' | 'R'][]) {
      g.strokeStyle = COL[side]; g.lineWidth = 2; g.beginPath()
      r.hist.forEach(([t, v], i) => (i ? g.lineTo(X(t), Y(v)) : g.moveTo(X(t), Y(v))))
      g.stroke()
    }
    g.fillStyle = '#e2e8f0'; g.font = '12px monospace'
    g.fillText('cumulative miss/face vs. face-loop progress', hx, hy - 6)
    g.fillText(yMax.toFixed(2), hx - 40, hy + 10); g.fillText('0', hx - 14, hy + hh)
    g.fillText('0%', hx, hy + hh + 14); g.fillText('100%', hx + hw - 30, hy + hh + 14)
    g.fillStyle = '#4ade80'; g.fillText(`-- compulsory ${ideal.toFixed(3)} (each line loaded once)`, hx + 90, hy + hh + 14)
    g.fillStyle = '#94a3b8'
    g.fillText(`grid ${N}x${N}, cache ${lines} lines = ${lines * LINE} cells  | blue: in cache  red: miss  gray: evicted`, 20, H - 6)
  }

  useEffect(() => {
    let raf = 0
    const loop = () => {
      const s = sim.current!
      if (playing) {
        if (!stepFaces(speed)) setPlaying(false)
        if (s.frame % 12 === 0) setTick((t) => t + 1)
      }
      draw()
      raf = requestAnimationFrame(loop)
    }
    raf = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(raf)
  })

  const btn = { whiteSpace: 'nowrap' as const, padding: '6px 10px', borderRadius: 6, background: '#1e293b', color: '#e2e8f0', border: '1px solid #475569' }
  const sel = { width: '100%', background: '#1e293b', color: '#e2e8f0', border: '1px solid #475569', borderRadius: 6, padding: 4 }
  const done = sim.current.L.k >= sim.current.L.mesh.nf && sim.current.R.k >= sim.current.R.mesh.nf
  return (
    <div style={{ border: '1px solid #334155', borderRadius: 12, padding: 12, margin: '1.5rem 0', background: '#0b1220', color: '#e2e8f0' }}>
      <canvas ref={cvRef} width={W} height={H} style={{ width: '100%', height: 'auto', display: 'block', borderRadius: 8 }} />
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(150px,1fr))', gap: 10, marginTop: 10, fontSize: 14 }}>
        <label style={{ color: COL.L }}>
          left numbering
          <select value={kl} onChange={(e) => { const k = e.target.value as Kind; setPlaying(false); setKl(k); reset(N, k, kr) }} style={sel}>
            {KINDS.map((k) => <option key={k} value={k}>{k}</option>)}
          </select>
        </label>
        <label style={{ color: COL.R }}>
          right numbering
          <select value={kr} onChange={(e) => { const k = e.target.value as Kind; setPlaying(false); setKr(k); reset(N, kl, k) }} style={sel}>
            {KINDS.map((k) => <option key={k} value={k}>{k}</option>)}
          </select>
        </label>
        <label>
          grid N: {N}
          <input type="range" min={0} max={SIZES.length - 1} step={1} value={nIdx} onChange={(e) => { const v = Number(e.target.value); setPlaying(false); setNIdx(v); reset(SIZES[v]) }} style={{ width: '100%' }} />
        </label>
        <label>
          cache lines: {lines}
          <input type="range" min={0} max={CACHES.length - 1} step={1} value={cIdx} onChange={(e) => { setPlaying(false); setCIdx(Number(e.target.value)); reset() }} style={{ width: '100%' }} />
        </label>
        <label>
          faces/frame: {speed}
          <input type="range" min={20} max={2000} step={20} value={speed} onChange={(e) => setSpeed(Number(e.target.value))} style={{ width: '100%' }} />
        </label>
        <div style={{ display: 'flex', gap: 6, alignItems: 'end' }}>
          <button style={btn} onClick={() => { if (done) reset(); setPlaying(!playing) }}>{playing ? 'Pause' : 'Play'}</button>
          <button style={btn} onClick={() => { setPlaying(false); stepFaces(speed); setTick((t) => t + 1) }}>Step</button>
          <button style={btn} onClick={() => { setPlaying(false); reset() }}>Reset</button>
        </div>
      </div>
    </div>
  )
}
