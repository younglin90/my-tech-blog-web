'use client'
import { useEffect, useRef, useState } from 'react'

const W = 720
const H = 380
const N = 12 // interior + 2 boundary cells shown

type Mode = 'separate' | 'aliased'

// one cell-update of u_out(i) = (u_in(i-1) + u_in(i+1) + h^2 f)/2 with f = 0 and fixed ends
function initRow() {
  const r = new Array(N).fill(0)
  r[0] = 1 // left wall value 1, right wall 0 → information must travel from the left
  return r
}

export function AliasedSweepMemoryLab() {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [mode, setMode] = useState<Mode>('aliased')
  const [speed, setSpeed] = useState(4) // cell updates per second
  const [playing, setPlaying] = useState(true)
  const [read, setRead] = useState({ sweep: 0, i: 1, reach: 0 })
  const st = useRef({ inp: initRow(), out: initRow(), i: 1, sweep: 0, acc: 0, mode: 'aliased' as Mode, speed: 4 })

  const reset = () => {
    const s = st.current
    s.inp = initRow(); s.out = initRow(); s.i = 1; s.sweep = 0; s.acc = 0
  }

  const stepCell = () => {
    const s = st.current
    const src = s.mode === 'aliased' ? s.out : s.inp // aliased: u_in and u_out are the same memory
    s.out[s.i] = 0.5 * (src[s.i - 1] + src[s.i + 1])
    s.i++
    if (s.i > N - 2) {
      s.i = 1; s.sweep++
      if (s.mode === 'separate') s.inp = s.out.slice() // caller copies u_old = u before next call
    }
  }

  const draw = () => {
    const c = canvasRef.current
    if (!c) return 0
    const g = c.getContext('2d')!
    const s = st.current
    g.fillStyle = '#0f172a'; g.fillRect(0, 0, W, H)
    const x0 = 60, cw = (W - 100) / N, ch = 46
    const rows: { y: number; label: string; arr: number[] }[] =
      s.mode === 'aliased'
        ? [{ y: 110, label: 'u_in = u_out (same address)', arr: s.out }]
        : [{ y: 80, label: 'u_in (copy of old u)', arr: s.inp }, { y: 170, label: 'u_out', arr: s.out }]
    g.font = '13px monospace'
    for (const r of rows) {
      g.fillStyle = '#cbd5e1'; g.fillText(r.label, x0, r.y - 10)
      for (let k = 0; k < N; k++) {
        const v = r.arr[k]
        const bnd = k === 0 || k === N - 1
        g.fillStyle = bnd ? '#334155' : `rgba(56,189,248,${0.12 + 0.88 * Math.min(1, v * 2)})`
        g.fillRect(x0 + k * cw + 1, r.y, cw - 2, ch)
        g.fillStyle = v > 0.3 ? '#0f172a' : '#e2e8f0'
        g.fillText(v.toFixed(3), x0 + k * cw + 4, r.y + 28)
      }
    }
    // read arrows
    const rowIn = rows[0], rowOut = rows[rows.length - 1]
    const cx = (k: number) => x0 + k * cw + cw / 2
    const arrow = (xa: number, ya: number, xb: number, yb: number, col: string) => {
      g.strokeStyle = col; g.fillStyle = col; g.lineWidth = 2
      g.beginPath(); g.moveTo(xa, ya); g.lineTo(xb, yb); g.stroke()
      const a = Math.atan2(yb - ya, xb - xa)
      g.beginPath(); g.moveTo(xb, yb)
      g.lineTo(xb - 9 * Math.cos(a - 0.4), yb - 9 * Math.sin(a - 0.4))
      g.lineTo(xb - 9 * Math.cos(a + 0.4), yb - 9 * Math.sin(a + 0.4)); g.fill()
    }
    const i = s.i
    const leftFresh = s.mode === 'aliased' && i > 1
    if (s.mode === 'aliased') {
      const y = rowIn.y + ch + 6
      g.strokeStyle = '#fbbf24'; g.lineWidth = 3; g.strokeRect(x0 + i * cw, rowIn.y - 2, cw, ch + 4)
      arrow(cx(i - 1), y + 30, cx(i) - 6, y + 4, leftFresh ? '#f472b6' : '#94a3b8')
      arrow(cx(i + 1), y + 30, cx(i) + 6, y + 4, '#94a3b8')
    } else {
      g.strokeStyle = '#fbbf24'; g.lineWidth = 3; g.strokeRect(x0 + i * cw, rowOut.y - 2, cw, ch + 4)
      arrow(cx(i - 1), rowIn.y + ch, cx(i) - 6, rowOut.y - 4, '#94a3b8')
      arrow(cx(i + 1), rowIn.y + ch, cx(i) + 6, rowOut.y - 4, '#94a3b8')
    }
    // legend + front of information
    let reach = 0
    for (let k = 1; k < N - 1; k++) if (s.out[k] > 1e-12) reach = k
    g.fillStyle = '#e2e8f0'
    g.fillText(`sweep ${s.sweep}, updating i = ${i}`, x0, 260)
    g.fillText(`cells touched by the left wall value: ${reach} of ${N - 2}`, x0, 282)
    g.fillStyle = '#f472b6'; g.fillRect(x0, 302, 14, 4)
    g.fillStyle = '#cbd5e1'; g.fillText('pink = reads a value written in THIS sweep (Gauss–Seidel)', x0 + 22, 308)
    g.fillStyle = '#94a3b8'; g.fillRect(x0, 322, 14, 4)
    g.fillStyle = '#cbd5e1'; g.fillText('gray = reads a value from the previous sweep (Jacobi)', x0 + 22, 328)
    g.fillText('left wall u = 1, right wall u = 0, f = 0', x0, 356)
    return reach
  }

  useEffect(() => {
    st.current.mode = mode; reset(); draw()
    setRead({ sweep: 0, i: 1, reach: 0 })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode])
  useEffect(() => { st.current.speed = speed }, [speed])

  useEffect(() => {
    let raf = 0, last = performance.now(), frame = 0
    const loop = (t: number) => {
      const s = st.current
      if (playing) {
        s.acc += ((t - last) / 1000) * s.speed
        while (s.acc >= 1) { stepCell(); s.acc -= 1 }
      }
      last = t
      const reach = draw()
      if (++frame % 12 === 0) setRead({ sweep: s.sweep, i: s.i, reach })
      raf = requestAnimationFrame(loop)
    }
    raf = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(raf)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playing])

  return (
    <div className="my-6 rounded-lg border border-slate-700 bg-slate-900 p-3 text-sm text-slate-200">
      <canvas ref={canvasRef} width={W} height={H} className="w-full rounded" />
      <div className="mt-3 grid gap-2 sm:grid-cols-2">
        <label className="flex items-center gap-2">call
          <select value={mode} onChange={(e) => setMode(e.target.value as Mode)} className="rounded bg-slate-800 px-2 py-1 font-mono">
            <option value="separate">sweep(u_old, u, f)</option>
            <option value="aliased">sweep(u, u, f)</option>
          </select></label>
        <label className="flex items-center gap-2">speed
          <input type="range" min={1} max={40} step={1} value={speed} onChange={(e) => setSpeed(+e.target.value)} className="flex-1" />
          <span className="w-20 font-mono">{speed} cell/s</span></label>
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        <button onClick={() => setPlaying((v) => !v)} className="rounded bg-sky-600 px-3 py-1">{playing ? 'Pause' : 'Play'}</button>
        <button onClick={() => { setPlaying(false); stepCell(); draw() }} className="rounded bg-slate-700 px-3 py-1">Step (1 cell)</button>
        <button onClick={() => { reset(); draw(); setRead({ sweep: 0, i: 1, reach: 0 }) }} className="rounded bg-slate-700 px-3 py-1">Reset</button>
      </div>
      <div className="mt-3 grid grid-cols-3 gap-x-4 font-mono text-xs">
        <span>sweep = {read.sweep}</span>
        <span>i = {read.i}</span>
        <span>wall signal reach = {read.reach}</span>
      </div>
    </div>
  )
}
