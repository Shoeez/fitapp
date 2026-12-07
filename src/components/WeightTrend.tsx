import { Dumbbell } from 'lucide-react'
import type { WeightEntry } from '../db/types'
import { DAY, fmtDate, startOfDay } from '../lib/date'
import { weightTrend } from '../lib/trend'

// weight line with workout markers and a dashed projection toward the goal
export function WeightTrend({
  weights,
  workoutDays,
  goal,
  paceLbs,
  days = 28,
}: {
  weights: WeightEntry[]
  workoutDays: number[]
  goal: number
  paceLbs: number
  days?: number
}) {
  const W = 340
  const H = 150
  const padT = 22
  const padB = 8
  const today = startOfDay().getTime()
  const ahead = 14
  const from = today - days * DAY
  const to = today + ahead * DAY
  const all = weightTrend(weights).filter((w) => w.at >= from)
  const pts = all.map((w) => ({ t: w.at, v: w.trend }))
  const raw = all.map((w) => ({ t: w.at, v: w.lbs }))
  if (!pts.length) return null
  const last = pts[pts.length - 1]
  const daysAhead = (to - last.t) / DAY
  const proj = { t: to, v: Math.max(goal, last.v - (paceLbs * daysAhead) / 7) }
  const vals = [...pts.map((p) => p.v), ...raw.map((p) => p.v), proj.v]
  const min = Math.min(...vals) - 1
  const max = Math.max(...vals) + 1
  const x = (t: number) => ((t - from) / (to - from)) * W
  const y = (v: number) => padT + (1 - (v - min) / (max - min)) * (H - padT - padB)
  const line = pts.map((p, i) => `${i ? 'L' : 'M'}${x(p.t).toFixed(1)},${y(p.v).toFixed(1)}`).join(' ')
  const area = `${line} L${x(last.t).toFixed(1)},${H} L${x(pts[0].t).toFixed(1)},${H} Z`
  const ticks = [from, from + (days / 2) * DAY, today, to]
  const markers = workoutDays.filter((d) => d >= from && d <= today)
  return (
    <div>
      <div style={{ position: 'relative' }}>
        <svg viewBox={`0 0 ${W} ${H}`} style={{ width: '100%', height: 'auto', display: 'block', overflow: 'visible' }} aria-label="Weight trend">
          <defs>
            <linearGradient id="wt-fill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#fff" stopOpacity="0.08" />
              <stop offset="1" stopColor="#fff" stopOpacity="0" />
            </linearGradient>
          </defs>
          {markers.map((d) => (
            <rect key={d} x={x(d) - 5} y={padT} width={10} height={H - padT} rx={4} fill="rgba(255,255,255,0.06)" />
          ))}
          <line x1={x(today)} x2={x(today)} y1={padT - 10} y2={H} stroke="rgba(255,255,255,0.35)" strokeWidth="1" />
          {pts.length > 1 && <path d={area} fill="url(#wt-fill)" />}
          {raw.map((p) => (
            <circle key={p.t} cx={x(p.t)} cy={y(p.v)} r="2.4" fill="rgba(255,255,255,0.35)" />
          ))}
          {pts.length > 1 && <path d={line} fill="none" stroke="#fff" strokeWidth="2.2" strokeLinejoin="round" strokeLinecap="round" />}
          <path d={`M${x(last.t)},${y(last.v)} L${x(proj.t)},${y(proj.v)}`} fill="none" stroke="rgba(255,255,255,0.55)" strokeWidth="1.4" strokeDasharray="4 5" />
          <circle cx={x(last.t)} cy={y(last.v)} r="5" fill="#fff" stroke="#000" strokeWidth="2" />
        </svg>
        {markers.map((d) => (
          <Dumbbell key={d} size={11} color="var(--text-3)" style={{ position: 'absolute', top: 0, left: `calc(${(x(d) / W) * 100}% - 5.5px)` }} />
        ))}
      </div>
      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, color: 'var(--text-3)', marginTop: 8 }}>
        {ticks.map((t, i) => (
          <span key={i} style={{ color: t === today ? 'var(--text)' : undefined }}>
            {t === today ? 'Today' : fmtDate(t, { month: 'short', day: 'numeric' })}
          </span>
        ))}
      </div>
    </div>
  )
}
