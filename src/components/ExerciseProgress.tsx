import { useMemo, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../db/db'
import { fmtDate } from '../lib/date'
import { fmtNumber } from '../lib/stats'
import { Chips } from './ui'
import st from './ExerciseInfo.module.css'

type M = 'top' | 'e1rm' | 'vol'
const METRICS: { id: M; label: string }[] = [
  { id: 'top', label: 'Heaviest' },
  { id: 'e1rm', label: 'Est. max' },
  { id: 'vol', label: 'Volume' },
]
// Epley, capped so a 30 rep set doesn't claim a silly max
const e1rm = (w: number, r: number) => (r <= 1 ? w : w * (1 + Math.min(r, 12) / 30))

export default function ExerciseProgress({ id }: { id: string }) {
  const [m, setM] = useState<M>('e1rm')
  const all = useLiveQuery(async () => {
    const done = await db.sessions.where('status').equals('done').sortBy('startedAt')
    return done
      .map((s) => {
        const sets = s.exercises.find((x) => x.exerciseId === id)?.sets.filter((y) => y.done && y.weight && y.reps) ?? []
        if (!sets.length) return null
        return {
          at: s.startedAt,
          top: Math.max(...sets.map((x) => x.weight!)),
          e1rm: Math.round(Math.max(...sets.map((x) => e1rm(x.weight!, x.reps!)))),
          vol: sets.reduce((n, x) => n + x.weight! * x.reps!, 0),
        }
      })
      .filter((x): x is NonNullable<typeof x> => !!x)
  }, [id])

  const chart = useMemo(() => {
    if (!all || all.length < 2) return null
    const W = 320, H = 120, P = 10
    const vals = all.map((a) => a[m])
    const lo = Math.min(...vals), hi = Math.max(...vals)
    const span = hi - lo || 1
    const x = (i: number) => P + (i / (all.length - 1)) * (W - P * 2)
    const y = (v: number) => H - P - ((v - lo) / span) * (H - P * 2)
    const pts = vals.map((v, i) => [x(i), y(v)])
    const d = pts.map((p, i) => `${i ? 'L' : 'M'}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' ')
    const area = `${d} L${pts[pts.length - 1][0]},${H} L${pts[0][0]},${H} Z`
    return { W, H, d, area, pts, lo, hi }
  }, [all, m])

  if (!all || !all.length) return null
  const rec = {
    top: Math.max(...all.map((a) => a.top)),
    e1rm: Math.max(...all.map((a) => a.e1rm)),
    vol: Math.max(...all.map((a) => a.vol)),
  }
  const first = all[0][m]
  const last = all[all.length - 1][m]
  const gain = last - first
  return (
    <div className={st.prog}>
      <div className={st.records}>
        <div>
          <b className="num">{rec.top}</b>
          <span>Heaviest lbs</span>
        </div>
        <div>
          <b className="num">{rec.e1rm}</b>
          <span>Est. max lbs</span>
        </div>
        <div>
          <b className="num">{fmtNumber(rec.vol)}</b>
          <span>Best volume</span>
        </div>
      </div>
      {chart ? (
        <>
          <Chips items={METRICS} value={m} onChange={setM} />
          <svg viewBox={`0 0 ${chart.W} ${chart.H}`} className={st.progChart} aria-label="Progress over time">
            <defs>
              <linearGradient id="pg" x1="0" x2="0" y1="0" y2="1">
                <stop offset="0" stopColor="var(--teal)" stopOpacity="0.35" />
                <stop offset="1" stopColor="var(--teal)" stopOpacity="0" />
              </linearGradient>
            </defs>
            <path d={chart.area} fill="url(#pg)" />
            <path d={chart.d} fill="none" stroke="var(--teal)" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />
            {chart.pts.map((p, i) => (
              <circle key={i} cx={p[0]} cy={p[1]} r={i === chart.pts.length - 1 ? 4.5 : 2.5} fill={i === chart.pts.length - 1 ? '#fff' : 'var(--teal)'} />
            ))}
          </svg>
          <div className={st.progFoot}>
            <span>{fmtDate(all[0].at, { month: 'short', day: 'numeric' })}</span>
            <span className={gain > 0 ? st.up : undefined}>
              {gain > 0 ? `Up ${fmtNumber(Math.round(gain))} lbs over ${all.length} workouts` : gain < 0 ? `Down ${fmtNumber(Math.round(-gain))} lbs, a lighter day happens` : 'Holding steady'}
            </span>
          </div>
        </>
      ) : (
        <p className={st.progFoot}>Do this exercise once more to see your progress chart.</p>
      )}
    </div>
  )
}
