import { addDays, dayKey, fmtDate, startOfDay } from '../lib/date'
import st from './charts.module.css'

// vertical bars with labels underneath
export function Bars({
  data,
  height = 120,
  color = 'var(--text)',
  highlightLast = true,
}: {
  data: { label: string; value: number }[]
  height?: number
  color?: string
  highlightLast?: boolean
}) {
  const max = Math.max(1, ...data.map((d) => d.value))
  return (
    <div className={st.bars} style={{ height: height + 22 }}>
      {data.map((d, i) => {
        const last = i === data.length - 1
        return (
          <div key={i} className={st.barCol}>
            <div className={st.barTrack} style={{ height }}>
              <div
                className={st.bar}
                style={{
                  height: d.value ? `${Math.max(6, (d.value / max) * 100)}%` : 4,
                  background: d.value ? (highlightLast && !last ? 'var(--surface-3)' : color) : 'var(--surface-2)',
                }}
              />
            </div>
            <div className={st.barLabel} style={{ color: last ? 'var(--text)' : undefined }}>
              {d.label}
            </div>
          </div>
        )
      })}
    </div>
  )
}

// dot calendar like a contribution grid, one block per month
export function DotCalendar({ active, months = 3 }: { active: Set<string>; months?: number }) {
  const today = startOfDay()
  const blocks = Array.from({ length: months }, (_, i) => {
    const first = new Date(today.getFullYear(), today.getMonth() - (months - 1 - i), 1)
    const daysIn = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate()
    const lead = (first.getDay() + 6) % 7
    const cells: ({ key: string; future: boolean; today: boolean } | null)[] = Array(lead).fill(null)
    for (let d = 0; d < daysIn; d++) {
      const date = addDays(first, d)
      cells.push({ key: dayKey(date), future: date > today, today: dayKey(date) === dayKey(today) })
    }
    return { label: fmtDate(first, { month: 'short' }), cells }
  })
  return (
    <div className={st.cal}>
      {blocks.map((b) => (
        <div key={b.label} className={st.calMonth}>
          <div className={st.calLabel}>{b.label}</div>
          <div className={st.calGrid}>
            {b.cells.map((c, i) =>
              c ? (
                <span
                  key={i}
                  className={st.dot}
                  data-on={active.has(c.key) || undefined}
                  data-future={c.future || undefined}
                  data-today={c.today || undefined}
                />
              ) : (
                <span key={i} />
              ),
            )}
          </div>
        </div>
      ))}
    </div>
  )
}

// simple line for body weight
export function Spark({ values, height = 56 }: { values: number[]; height?: number }) {
  if (values.length < 2) return null
  const w = 300
  const min = Math.min(...values)
  const max = Math.max(...values)
  const span = max - min || 1
  const pts = values.map((v, i) => [(i / (values.length - 1)) * w, height - 6 - ((v - min) / span) * (height - 12)])
  const d = pts.map((p, i) => `${i ? 'L' : 'M'}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' ')
  const last = pts[pts.length - 1]
  return (
    <svg viewBox={`0 0 ${w} ${height}`} preserveAspectRatio="none" style={{ width: '100%', height }} aria-hidden>
      <path d={d} fill="none" stroke="var(--text-2)" strokeWidth="1.5" vectorEffect="non-scaling-stroke" />
      <circle cx={last[0]} cy={last[1]} r="3.5" fill="var(--accent)" vectorEffect="non-scaling-stroke" />
    </svg>
  )
}
