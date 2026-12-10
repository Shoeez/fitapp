import { useMemo } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { motion } from 'motion/react'
import { Beef, CalendarCheck, Droplet, Flag, Flame, Moon, Share, TrendingDown } from 'lucide-react'
import { shareCard } from '../../lib/share'
import { db } from '../../db/db'
import type { Profile, Session } from '../../db/types'
import { getExercise } from '../../db/exercises'
import { Section, cx, ui } from '../../components/ui'
import { DAY, dayKey, fmtDate, startOfDay } from '../../lib/date'
import { fmtNumber } from '../../lib/stats'
import { totals, useTargets } from '../../lib/profile'
import type { TrendPoint } from '../../lib/trend'
import st from './Progress.module.css'

type Insight = { icon: typeof Flame; tone: 'good' | 'watch'; text: string; score: number }

// plain sentences from the last four weeks, the most useful first
export function Insights({ sessions }: { sessions: Session[] }) {
  const { t } = useTargets()
  const data = useLiveQuery(async () => {
    const today = startOfDay().getTime()
    const days = Array.from({ length: 28 }, (_, i) => dayKey(today - (27 - i) * DAY))
    const food = await db.food.where('date').anyOf(days).toArray()
    const water = await db.water.where('date').anyOf(days).toArray()
    return { days, food, water }
  }, [])

  const list = useMemo(() => {
    if (!data || !t) return null
    const { days, food, water } = data
    const per = days.map((d) => {
      const f = food.filter((x) => x.date === d)
      const tot = totals(f)
      const dow = new Date(d + 'T12:00').getDay()
      return { d, logged: f.length > 0, kcal: tot.kcal, protein: tot.protein, weekend: dow === 0 || dow === 6, ml: water.find((w) => w.date === d)?.ml ?? 0 }
    })
    const logged = per.filter((p) => p.logged)
    const out: Insight[] = []
    const last14 = per.slice(-14).filter((p) => p.logged).length
    if (last14 >= 12) out.push({ icon: CalendarCheck, tone: 'good', text: `You logged ${last14} of the last 14 days. Logging most days is the habit that best predicts weight loss.`, score: 2 })
    else out.push({ icon: CalendarCheck, tone: 'watch', text: `You logged ${last14} of the last 14 days. Even a rough log on busy days keeps the numbers honest.`, score: 6 - last14 / 3 })

    const wk = logged.filter((p) => p.weekend)
    const wd = logged.filter((p) => !p.weekend)
    if (wk.length >= 2 && wd.length >= 4) {
      const a = wk.reduce((n, p) => n + p.kcal, 0) / wk.length
      const b = wd.reduce((n, p) => n + p.kcal, 0) / wd.length
      const gap = Math.round((a - b) / 10) * 10
      if (gap >= 200) out.push({ icon: Flame, tone: 'watch', text: `You eat about ${fmtNumber(gap)} more on weekends. Planning one weekend meal ahead usually closes most of that.`, score: 5 + gap / 300 })
      else if (Math.abs(gap) < 120) out.push({ icon: Flame, tone: 'good', text: 'Weekends look like weekdays. That consistency is rare and it pays off.', score: 1.5 })
    }

    const p7 = per.slice(-7).filter((p) => p.logged)
    if (p7.length >= 3) {
      const hit = p7.filter((p) => p.protein >= t.protein * 0.9).length
      out.push(
        hit >= p7.length - 1
          ? { icon: Beef, tone: 'good', text: `Protein goal hit ${hit} of ${p7.length} logged days this week. That protects muscle while you lose fat.`, score: 1.8 }
          : { icon: Beef, tone: 'watch', text: `Protein goal hit ${hit} of ${p7.length} logged days. Adding eggs, Greek yogurt or a shake to breakfast is the easiest fix.`, score: 4 + (p7.length - hit) / 2 },
      )
      const over = p7.filter((p) => p.kcal > t.kcal * 1.1).length
      if (over >= 3) out.push({ icon: TrendingDown, tone: 'watch', text: `Over your calories on ${over} of ${p7.length} days this week. Look at the biggest item on those days, it is often one snack or drink.`, score: 5 + over / 2 })
      else if (over === 0) out.push({ icon: TrendingDown, tone: 'good', text: 'No days over your calories this week. Steady weeks like this are what move the trend.', score: 2.2 })
    }

    // rest days vs lifting days
    const liftDays = new Set(sessions.map((s) => dayKey(s.startedAt)))
    const lift = logged.filter((p) => liftDays.has(p.d))
    const rest = logged.filter((p) => !liftDays.has(p.d))
    if (lift.length >= 3 && rest.length >= 3) {
      const a = lift.reduce((n, p) => n + p.protein, 0) / lift.length
      const b = rest.reduce((n, p) => n + p.protein, 0) / rest.length
      if (a - b >= 20) out.push({ icon: Moon, tone: 'watch', text: `Protein drops about ${Math.round(a - b)}g on rest days. Muscles rebuild on rest days, so keep it up then too.`, score: 3.5 })
    }

    const w7 = per.slice(-7).filter((p) => p.ml > 0)
    if (w7.length >= 3) {
      const avg = w7.reduce((n, p) => n + p.ml, 0) / w7.length
      if (avg < t.waterMl * 0.75) out.push({ icon: Droplet, tone: 'watch', text: `Water averages ${(avg / 1000).toFixed(1)} L, under your ${(t.waterMl / 1000).toFixed(1)} L goal. Low water can hide fat loss on the scale.`, score: 3 })
    }
    return out.sort((a, b) => b.score - a.score).slice(0, 3)
  }, [data, t, sessions])

  if (!list || !list.length) return null
  return (
    <Section title="Insights">
      <div className={cx(ui.card, st.insights)}>
        {list.map((x, i) => {
          const Icon = x.icon
          return (
            <motion.div key={x.text} className={st.insight} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.15 + i * 0.08 }}>
              <span className={st.insIcon} data-tone={x.tone}>
                <Icon size={16} />
              </span>
              <p>{x.text}</p>
            </motion.div>
          )
        })}
      </div>
    </Section>
  )
}

// next stops on the way down, each with a date from the current pace
export function Milestones({ profile, trend, current }: { profile: Profile; trend: TrendPoint[]; current: number }) {
  const goal = profile.goalWeightLbs
  if (current <= goal) return null
  // lbs per day over the last three weeks of trend
  const now = trend[trend.length - 1]
  const back = [...trend].reverse().find((p) => p.at <= now.at - 21 * DAY) ?? trend[0]
  const span = (now.at - back.at) / DAY
  const rate = span >= 7 ? (back.trend - now.trend) / span : profile.paceLbs / 7
  const usable = rate > 0.01
  const first = Math.floor((current - 0.01) / 5) * 5
  const stops: number[] = []
  for (let v = first; v > goal && stops.length < 3; v -= 5) stops.push(v)
  stops.push(goal)
  const when = (v: number) => (usable ? fmtDate(Date.now() + ((current - v) / rate) * DAY, { month: 'short', day: 'numeric' }) : '—')
  return (
    <Section title="Next milestones">
      <div className={cx(ui.card, st.miles)}>
        {stops.map((v, i) => {
          const isGoal = i === stops.length - 1
          return (
            <div key={v} className={st.mile} data-goal={isGoal || undefined}>
              <span className={st.mileDot}>{isGoal ? <Flag size={13} /> : null}</span>
              <div className={st.mileMain}>
                <b className="num">{Math.round(v * 10) / 10} lbs</b>
                <small>{isGoal ? 'Goal' : `${Math.round((current - v) * 10) / 10} lbs to go`}</small>
              </div>
              <span className={st.mileDate}>{when(v)}</span>
            </div>
          )
        })}
        <p className={st.mileFoot}>{usable ? `At your 3 week pace of ${(rate * 7).toFixed(1)} lbs a week. One week can run faster or slower.` : 'Dates appear once your trend is heading down.'}</p>
      </div>
    </Section>
  )
}

const MUSCLES = ['chest', 'back', 'shoulders', 'biceps', 'triceps', 'quads', 'hamstrings', 'glutes', 'calves', 'abs']
// the exercise data uses finer names
const GROUP: Record<string, string> = { lats: 'back', 'middle back': 'back', 'lower back': 'back', traps: 'back', quadriceps: 'quads', abdominals: 'abs', adductors: 'quads', abductors: 'glutes' }
const group = (m: string) => GROUP[m] ?? m

// working sets per muscle over the last 7 days, secondary muscles count half
export function MuscleWeek({ sessions }: { sessions: Session[] }) {
  const rows = useMemo(() => {
    const since = Date.now() - 7 * DAY
    const m = new Map<string, number>()
    for (const s of sessions) {
      if (s.startedAt < since) continue
      for (const ex of s.exercises) {
        const info = getExercise(ex.exerciseId)
        if (!info) continue
        const n = ex.sets.filter((x) => x.done).length
        const prim = new Set((info.primary ?? []).map(group))
        const sec = new Set((info.secondary ?? []).map(group).filter((g) => !prim.has(g)))
        for (const p of prim) m.set(p, (m.get(p) ?? 0) + n)
        for (const p of sec) m.set(p, (m.get(p) ?? 0) + n / 2)
      }
    }
    return MUSCLES.map((k) => ({ k, n: Math.round(m.get(k) ?? 0) })).filter((r) => r.n > 0 || MUSCLES.indexOf(r.k) < 8)
  }, [sessions])
  const max = Math.max(10, ...rows.map((r) => r.n))
  const missed = rows.filter((r) => r.n === 0).map((r) => r.k)
  if (!rows.some((r) => r.n > 0)) return null
  return (
    <div className={cx(ui.card, st.muscles)}>
      <div className={st.kicker}>Sets per muscle, last 7 days</div>
      {rows
        .sort((a, b) => b.n - a.n)
        .map((r, i) => (
          <div key={r.k} className={st.mRow}>
            <span className={st.mName}>{r.k}</span>
            <div className={st.mBar}>
              <motion.i initial={{ width: 0 }} animate={{ width: `${(r.n / max) * 100}%` }} transition={{ type: 'spring', stiffness: 90, damping: 18, delay: 0.1 + i * 0.04 }} data-sweet={r.n >= 10 || undefined} />
            </div>
            <b className="num">{r.n}</b>
          </div>
        ))}
      <p className={st.mFoot}>{missed.length ? `Nothing for ${missed.join(', ')} this week. 10 to 20 sets a week per muscle is the usual sweet spot.` : 'Every main muscle got work this week. 10 to 20 sets each is the usual sweet spot.'}</p>
    </div>
  )
}

// this month at a glance, with a picture to share
export function MonthRecap({ sessions, trend }: { sessions: Session[]; trend: TrendPoint[] }) {
  const now = new Date()
  const m0 = new Date(now.getFullYear(), now.getMonth(), 1).getTime()
  const days = useLiveQuery(async () => {
    const rows = await db.food.where('date').aboveOrEqual(dayKey(m0)).toArray()
    return new Set(rows.map((r) => r.date)).size
  }, [m0])
  const month = sessions.filter((s) => s.startedAt >= m0)
  const vol = month.reduce((n, s) => n + s.exercises.reduce((a, x) => a + x.sets.reduce((b, y) => b + (y.done && !y.warmup && y.weight && y.reps ? y.weight * y.reps : 0), 0), 0), 0)
  const before = [...trend].reverse().find((p) => p.at < m0) ?? trend[0]
  const last = trend[trend.length - 1]
  const change = before && last ? Math.round((last.trend - before.trend) * 10) / 10 : null
  const name = fmtDate(now, { month: 'long' })
  const stats = [
    { label: 'lbs this month', value: change === null ? '—' : `${change > 0 ? '+' : change < 0 ? '−' : ''}${Math.abs(change)}` },
    { label: 'workouts', value: String(month.length) },
    { label: 'days logged', value: String(days ?? 0) },
    { label: 'lbs lifted', value: vol >= 10000 ? `${Math.round(vol / 1000)}k` : fmtNumber(Math.round(vol)) },
  ]
  return (
    <Section title={`${name} so far`}>
      <div className={cx(ui.card, st.recap)}>
        <div className={st.recapGrid}>
          {stats.map((s) => (
            <div key={s.label}>
              <b className="num">{s.value}</b>
              <span>{s.label}</span>
            </div>
          ))}
        </div>
        <button
          type="button"
          className={st.recapShare}
          onClick={() => shareCard({ kicker: `${name} ${now.getFullYear()}`, title: 'My month', big: stats[0].value, bigUnit: 'lbs', stats: stats.slice(1), foot: change !== null && change < 0 ? 'Trending down, one day at a time' : 'Showing up is the whole game' }, `${name}-recap`)}
        >
          <Share size={16} /> Share my month
        </button>
      </div>
    </Section>
  )
}
