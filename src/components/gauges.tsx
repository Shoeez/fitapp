import type { ReactNode } from 'react'

const polar = (cx: number, cy: number, r: number, deg: number) => {
  const a = ((deg - 90) * Math.PI) / 180
  return [cx + r * Math.cos(a), cy + r * Math.sin(a)]
}

const arcPath = (cx: number, cy: number, r: number, from: number, to: number) => {
  const [x1, y1] = polar(cx, cy, r, from)
  const [x2, y2] = polar(cx, cy, r, to)
  const large = to - from > 180 ? 1 : 0
  return `M ${x1} ${y1} A ${r} ${r} 0 ${large} 1 ${x2} ${y2}`
}

// instrument style gauge with tick marks, the lit ticks show progress
export function TickGauge({
  value,
  size = 320,
  sweep = 240,
  color = 'var(--teal)',
  over = false,
  children,
  left,
  right,
}: {
  value: number
  size?: number
  sweep?: number
  color?: string
  over?: boolean
  children?: ReactNode
  left?: ReactNode
  right?: ReactNode
}) {
  const v = Math.max(0, Math.min(1, value))
  const c = size / 2
  const start = -sweep / 2
  const end = sweep / 2
  const ticks = 72
  const rOuter = c - 4
  const rArc = c - 30
  const knob = polar(c, c, rArc, start + sweep * v)
  const height = c - rOuter * Math.cos(((sweep / 2) * Math.PI) / 180) + 8
  const id = `g${Math.round(v * 1000)}${size}`
  return (
    <div style={{ position: 'relative', width: '100%', maxWidth: size, margin: '0 auto' }}>
      <svg viewBox={`0 0 ${size} ${height}`} style={{ width: '100%', height: 'auto', overflow: 'visible' }} aria-hidden>
        <defs>
          <linearGradient id={id} x1="0" x2="1">
            <stop offset="0" stopColor={color} stopOpacity="0.5" />
            <stop offset="1" stopColor={over ? 'var(--pink)' : '#fff'} />
          </linearGradient>
        </defs>
        {Array.from({ length: ticks + 1 }, (_, i) => {
          const deg = start + (sweep * i) / ticks
          const major = i % 6 === 0
          const lit = i / ticks <= v
          const [x1, y1] = polar(c, c, rOuter, deg)
          const [x2, y2] = polar(c, c, rOuter - (major ? 16 : 9), deg)
          return (
            <line
              key={i}
              x1={x1}
              y1={y1}
              x2={x2}
              y2={y2}
              stroke={lit ? (over ? 'var(--pink)' : '#fff') : 'rgba(255,255,255,0.22)'}
              strokeWidth={major ? 1.6 : 1}
              strokeLinecap="round"
              opacity={lit ? 0.55 + 0.45 * (i / ticks / Math.max(v, 0.01)) : 1}
            />
          )
        })}
        <path d={arcPath(c, c, rArc, start, end)} fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth="2" />
        {v > 0.005 && <path d={arcPath(c, c, rArc, start, start + sweep * v)} fill="none" stroke={`url(#${id})`} strokeWidth="3" strokeLinecap="round" />}
        <circle cx={knob[0]} cy={knob[1]} r="8" fill="#fff" />
        <circle cx={knob[0]} cy={knob[1]} r="3.5" fill={over ? 'var(--pink)' : color} />
      </svg>
      <div style={{ position: 'absolute', inset: '22% 0 auto 0', display: 'flex', flexDirection: 'column', alignItems: 'center' }}>{children}</div>
      {(left || right) && (
        <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: -6, padding: '0 4px' }}>
          <div>{left}</div>
          <div style={{ textAlign: 'right' }}>{right}</div>
        </div>
      )}
    </div>
  )
}

// smooth half-ring like the macro and demographic gauges
export function Arc({ value, size = 120, stroke = 8, color = '#fff', track = 'rgba(255,255,255,0.1)', children }: { value: number; size?: number; stroke?: number; color?: string; track?: string; children?: ReactNode }) {
  const v = Math.max(0, Math.min(1, value))
  const c = size / 2
  const r = c - stroke
  const sweep = 260
  const start = -sweep / 2
  const knob = polar(c, c, r, start + sweep * v)
  return (
    <div style={{ position: 'relative', width: size, height: size * 0.86, flexShrink: 0 }}>
      <svg viewBox={`0 0 ${size} ${size}`} width={size} height={size} aria-hidden>
        <path d={arcPath(c, c, r, start, start + sweep)} fill="none" stroke={track} strokeWidth={stroke} strokeLinecap="round" />
        {v > 0.005 && <path d={arcPath(c, c, r, start, start + sweep * v)} fill="none" stroke={color} strokeWidth={stroke} strokeLinecap="round" />}
        {v > 0.005 && <circle cx={knob[0]} cy={knob[1]} r={stroke / 2 - 1.5} fill="#0b0b0c" />}
      </svg>
      <div style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', paddingTop: size * 0.04 }}>{children}</div>
    </div>
  )
}

export function MiniBar({ value, color }: { value: number; color: string }) {
  const v = Math.max(0, Math.min(1, value))
  return (
    <div style={{ height: 6, borderRadius: 3, background: 'rgba(255,255,255,0.1)', overflow: 'hidden' }}>
      <div style={{ width: `${v * 100}%`, height: '100%', borderRadius: 3, background: color, transition: 'width 0.5s var(--ease)' }} />
    </div>
  )
}
