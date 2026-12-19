'use client'
import { useEffect, useRef, useState } from 'react'

const W = 720
const H = 400
const NC = 100 // cells on the periodic tube

type Scheme = 'explicit' | 'psplit'

export function PressureSplitWaveSpeedLab() {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [logM, setLogM] = useState(-2)
  const [nu, setNu] = useState(0.3)
  const [scheme, setScheme] = useState<Scheme>('psplit')
  const [playing, setPlaying] = useState(true)
  const [read, setRead] = useState({ step: 0, lap: 0 })
  const st = useRef({ k: 0, acc: 0 })

  const M = 10 ** logM
  const dx = 1 / NC
  // explicit: acoustic CFL 0.9 ; P-split: material CFL nu
  const dt = scheme === 'explicit' ? (0.9 * dx) / (M + 1) : (nu * dx) / M
  const acCfl = (dt * (M + 1)) / dx
  const matCfl = (dt * M) / dx
  const stepsPerLap = Math.ceil(1 / M / dt)
  const alpha = scheme === 'explicit' ? M + 1 : M // LLF dissipation speed
  const alphaRatio = (M + 1) / M

  useEffect(() => {
    st.current = { k: 0, acc: 0 }
  }, [logM, nu, scheme])

  useEffect(() => {
    let raf = 0
    let frame = 0
    const draw = () => {
      const c = canvasRef.current
      if (!c) return
      const g = c.getContext('2d')
      if (!g) return
      const s = st.current
      // blob takes ~6 s of wall time per lap -> steps advance accordingly
      if (playing) {
        s.acc += stepsPerLap / 360
        while (s.acc >= 1) { s.k++; s.acc -= 1 }
      }
      const t = s.k * dt
      g.fillStyle = '#0b1020'
      g.fillRect(0, 0, W, H)
      const x0 = 40, x1 = W - 20
      const X = (x: number) => x0 + (((x % 1) + 1) % 1) * (x1 - x0)
      // tube & cells
      const ty = 120
      g.strokeStyle = '#334155'
      g.lineWidth = 1
      for (let i = 0; i <= NC; i += 1) {
        const xx = x0 + (i / NC) * (x1 - x0)
        g.beginPath(); g.moveTo(xx, ty - (i % 10 === 0 ? 10 : 4)); g.lineTo(xx, ty); g.stroke()
      }
      g.beginPath(); g.moveTo(x0, ty); g.lineTo(x1, ty); g.stroke()
      g.fillStyle = '#94a3b8'; g.font = '12px sans-serif'
      g.fillText('periodic tube, 100 cells (x in [0,1])', x0, 30)
      // ghosts of previous steps
      const ghosts = 4
      for (let j = ghosts; j >= 0; j--) {
        const tj = Math.max(0, (s.k - j) * dt)
        const aB = j === 0 ? 1 : 0.15
        // entropy blob at u = M
        const xb = 0.5 + M * tj
        g.fillStyle = `rgba(251,191,36,${aB})`
        g.beginPath(); g.arc(X(xb), ty - 30, j === 0 ? 11 : 8, 0, 2 * Math.PI); g.fill()
        // sound pulses at u+c, u-c
        const xr = 0.25 + (M + 1) * tj, xl = 0.25 + (M - 1) * tj
        g.fillStyle = `rgba(56,189,248,${aB})`
        g.fillRect(X(xr) - 3, ty - 58, 6, 22)
        g.fillStyle = `rgba(244,114,182,${aB})`
        g.fillRect(X(xl) - 3, ty - 58, 6, 22)
      }
      // per-step jump bar
      const by = 190
      g.fillStyle = '#e2e8f0'; g.font = '13px sans-serif'
      g.fillText('distance travelled in ONE time step (cells)', x0, by - 18)
      const bar = (y: number, cells: number, col: string, lab: string) => {
        const wpx = Math.min(cells, NC) / NC * (x1 - x0)
        g.fillStyle = col; g.fillRect(x0, y, Math.max(wpx, 2), 14)
        g.fillStyle = '#cbd5e1'; g.font = '12px sans-serif'
        g.fillText(`${lab}: ${cells.toFixed(cells < 10 ? 2 : 1)} cells${cells > NC ? ' (> whole tube)' : ''}`, x0 + Math.min(wpx, x1 - x0 - 260) + 8, y + 12)
      }
      bar(by, matCfl, '#fbbf24', 'material wave u·dt/dx')
      bar(by + 24, acCfl, '#38bdf8', 'sound wave (|u|+c)·dt/dx')
      // dissipation coefficient
      const dy = 290
      g.fillStyle = '#e2e8f0'; g.font = '13px sans-serif'
      g.fillText('LLF numerical diffusion  α·dx/2  (log scale, felt by the slow blob)', x0, dy - 18)
      const L = (v: number) => (Math.log10(v) + 2.2) / 2.6 * (x1 - x0)
      g.fillStyle = scheme === 'explicit' ? '#38bdf8' : '#475569'
      g.fillRect(x0, dy, L(M + 1), 14)
      g.fillStyle = scheme === 'psplit' ? '#fbbf24' : '#475569'
      g.fillRect(x0, dy + 24, L(M), 14)
      g.fillStyle = '#cbd5e1'; g.font = '12px sans-serif'
      g.fillText(`explicit α = |u|+c = ${(M + 1).toFixed(3)}`, x0 + L(M + 1) + 8 > x1 - 200 ? x1 - 200 : x0 + L(M + 1) + 8, dy + 12)
      g.fillText(`P-split α = |u| = ${M.toFixed(3)}   ratio ${alphaRatio.toFixed(0)}×`, x0 + L(M) + 8, dy + 36)
      g.fillStyle = '#64748b'
      g.fillText('blob (yellow) moves at u; sound (blue/pink) at u±c; faint marks = previous steps', x0, H - 16)
      frame++
      if (frame % 12 === 0) setRead({ step: s.k, lap: t * M })
      raf = requestAnimationFrame(draw)
    }
    raf = requestAnimationFrame(draw)
    return () => cancelAnimationFrame(raf)
  }, [playing, M, dt, acCfl, matCfl, stepsPerLap, scheme, alphaRatio])

  const btn = 'px-3 py-1 rounded border border-slate-600 text-sm hover:bg-slate-700'
  return (
    <div className="my-6 rounded-lg border border-slate-700 bg-slate-900 p-3 text-slate-200">
      <canvas ref={canvasRef} width={W} height={H} className="w-full h-auto rounded" />
      <div className="mt-3 flex flex-wrap items-center gap-4 text-sm">
        <label className="flex items-center gap-2">Mach M = {M.toFixed(3)}
          <input type="range" min={-2} max={-0.3} step={0.05} value={logM} onChange={e => setLogM(+e.target.value)} />
        </label>
        <label className="flex items-center gap-2">P-split material CFL ν = {nu.toFixed(2)}
          <input type="range" min={0.1} max={1} step={0.05} value={nu} onChange={e => setNu(+e.target.value)} disabled={scheme === 'explicit'} />
        </label>
        <button className={btn} onClick={() => setScheme(scheme === 'explicit' ? 'psplit' : 'explicit')}>
          scheme: {scheme === 'explicit' ? 'explicit LLF (acoustic CFL 0.9)' : 'P-split (implicit pressure)'}
        </button>
        <button className={btn} onClick={() => setPlaying(!playing)}>{playing ? 'Pause' : 'Play'}</button>
        <button className={btn} onClick={() => { st.current.k++ }}>Step</button>
        <button className={btn} onClick={() => { st.current = { k: 0, acc: 0 } }}>Reset</button>
      </div>
      <div className="mt-2 grid grid-cols-2 gap-x-6 text-xs text-slate-300 sm:grid-cols-4">
        <span>acoustic CFL = {acCfl.toFixed(2)}</span>
        <span>material CFL = {matCfl.toFixed(3)}</span>
        <span>steps per blob lap = {stepsPerLap}</span>
        <span>step {read.step}, lap {read.lap.toFixed(2)}</span>
        <span>α used = {alpha.toFixed(3)}</span>
      </div>
    </div>
  )
}
