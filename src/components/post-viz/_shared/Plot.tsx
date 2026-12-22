'use client'

import type { ReactNode } from 'react'

// Small SVG line plot for the result figures. Linear or log axes, no dependencies.

export type Pt = [number, number]
export type Series = { pts: Pt[]; color: string; label?: string; dash?: string; dots?: boolean; width?: number }
type Axis = { min: number; max: number; label: string; log?: boolean; ticks?: number[]; fmt?: (v: number) => string }

const FONT = 'ui-monospace, SFMono-Regular, monospace'

function autoTicks(a: Axis): number[] {
  if (a.ticks) return a.ticks
  if (a.log) {
    const out: number[] = []
    for (let k = Math.ceil(Math.log10(a.min) - 1e-9); k <= Math.log10(a.max) + 1e-9; k++) out.push(10 ** k)
    return out
  }
  const raw = (a.max - a.min) / 5
  const mag = 10 ** Math.floor(Math.log10(raw))
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw * 0.999) ?? raw
  const out: number[] = []
  for (let v = Math.ceil(a.min / step - 1e-9) * step; v <= a.max + 1e-9 * step; v += step) out.push(Math.abs(v) < 1e-12 ? 0 : v)
  return out
}

export function Plot({
  series,
  x,
  y,
  w = 640,
  h = 300,
  title,
  children,
}: {
  series: Series[]
  x: Axis
  y: Axis
  w?: number
  h?: number
  title: string
  children?: (sx: (v: number) => number, sy: (v: number) => number) => ReactNode
}) {
  const L = 62
  const R = 14
  const T = 28
  const B = 42
  const map = (a: Axis, lo: number, hi: number) => (v: number) => {
    const t = a.log ? Math.log(Math.max(v, a.min * 1e-3) / a.min) / Math.log(a.max / a.min) : (v - a.min) / (a.max - a.min)
    return lo + t * (hi - lo)
  }
  const sx = map(x, L, w - R)
  const sy = map(y, h - B, T)
  const fmt = (a: Axis, v: number) => (a.fmt ? a.fmt(v) : String(parseFloat(v.toPrecision(4))))
  const id = `clip-${title.replace(/\W+/g, '')}`
  const named = series.filter((s) => s.label)
  return (
    <figure style={{ margin: 0 }}>
      <svg viewBox={`0 0 ${w} ${h}`} role="img" aria-label={title} style={{ width: '100%', height: 'auto', display: 'block' }}>
        <text x={L} y={17} fontSize={13} fill="#e2e8f0">
          {title}
        </text>
        <defs>
          <clipPath id={id}>
            <rect x={L} y={T} width={w - L - R} height={h - T - B} />
          </clipPath>
        </defs>
        {autoTicks(x).map((v) => (
          <g key={`x${v}`}>
            <line x1={sx(v)} x2={sx(v)} y1={T} y2={h - B} stroke="rgba(148,163,184,0.14)" />
            <text x={sx(v)} y={h - B + 16} fontSize={11} fill="#94a3b8" textAnchor="middle" fontFamily={FONT}>
              {fmt(x, v)}
            </text>
          </g>
        ))}
        {autoTicks(y).map((v) => (
          <g key={`y${v}`}>
            <line x1={L} x2={w - R} y1={sy(v)} y2={sy(v)} stroke="rgba(148,163,184,0.14)" />
            <text x={L - 7} y={sy(v) + 4} fontSize={11} fill="#94a3b8" textAnchor="end" fontFamily={FONT}>
              {fmt(y, v)}
            </text>
          </g>
        ))}
        <rect x={L} y={T} width={w - L - R} height={h - T - B} fill="none" stroke="rgba(148,163,184,0.4)" />
        <text x={(L + w - R) / 2} y={h - 8} fontSize={12} fill="#cbd5e1" textAnchor="middle">
          {x.label}
        </text>
        <text x={14} y={(T + h - B) / 2} fontSize={12} fill="#cbd5e1" textAnchor="middle" transform={`rotate(-90 14 ${(T + h - B) / 2})`}>
          {y.label}
        </text>
        <g clipPath={`url(#${id})`}>
          {series.map((s, i) =>
            s.dots ? (
              s.pts.map((p, k) => <circle key={`${i}-${k}`} cx={sx(p[0])} cy={sy(p[1])} r={4} fill={s.color} />)
            ) : (
              <polyline
                key={i}
                points={s.pts
                  .filter((p) => Number.isFinite(p[0]) && Number.isFinite(p[1]))
                  .map((p) => `${sx(p[0]).toFixed(2)},${sy(p[1]).toFixed(2)}`)
                  .join(' ')}
                fill="none"
                stroke={s.color}
                strokeWidth={s.width ?? 2}
                strokeDasharray={s.dash}
              />
            ),
          )}
          {children?.(sx, sy)}
        </g>
      </svg>
      {named.length > 0 && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px 16px', padding: `0 ${R}px 0 ${L / 6}px`, fontSize: 12 }}>
          {named.map((s) => (
            <span key={s.label} style={{ color: '#cbd5e1', display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <svg width={20} height={8} aria-hidden="true">
                {s.dots ? (
                  <circle cx={10} cy={4} r={4} fill={s.color} />
                ) : (
                  <line x1={0} x2={20} y1={4} y2={4} stroke={s.color} strokeWidth={2.5} strokeDasharray={s.dash} />
                )}
              </svg>
              {s.label}
            </span>
          ))}
        </div>
      )}
    </figure>
  )
}

export function Panel({ children }: { children: ReactNode }) {
  return (
    <div
      style={{
        border: '1px solid rgba(148,163,184,0.25)',
        borderRadius: 12,
        padding: 14,
        margin: '1.5rem 0',
        background: '#0f172a',
        color: '#e2e8f0',
        display: 'grid',
        gap: 12,
      }}
    >
      {children}
    </div>
  )
}

export function Slider({
  label,
  value,
  min,
  max,
  step,
  onChange,
  show,
}: {
  label: string
  value: number
  min: number
  max: number
  step: number
  onChange: (v: number) => void
  show?: string
}) {
  return (
    <label style={{ display: 'block', fontSize: 13, flex: '1 1 220px' }}>
      {label}: <strong style={{ fontFamily: FONT, color: '#f8fafc' }}>{show ?? value}</strong>
      <input
        type="range"
        aria-label={label}
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(parseFloat(e.target.value))}
        style={{ width: '100%', display: 'block', marginTop: 4 }}
      />
    </label>
  )
}

export function Controls({ children }: { children: ReactNode }) {
  return <div style={{ display: 'flex', flexWrap: 'wrap', gap: 16 }}>{children}</div>
}

export function Readout({ children }: { children: ReactNode }) {
  return <p style={{ margin: 0, fontSize: 13, lineHeight: 1.6, color: '#cbd5e1' }}>{children}</p>
}

export const C = { cyan: '#22d3ee', amber: '#fbbf24', pink: '#f472b6', green: '#34d399', red: '#f87171', gray: '#94a3b8', violet: '#a78bfa' }

export const range = (a: number, b: number, n: number) => Array.from({ length: n + 1 }, (_, i) => a + ((b - a) * i) / n)

export function bisect(f: (x: number) => number, a: number, b: number, it = 70) {
  let lo = a
  let hi = b
  const s = Math.sign(f(lo))
  for (let i = 0; i < it; i++) {
    const m = 0.5 * (lo + hi)
    if (Math.sign(f(m)) === s) lo = m
    else hi = m
  }
  return 0.5 * (lo + hi)
}
