import { enableReminders, loadReminders, needsInstall, pushSupported } from '../../lib/push'
import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { motion } from 'motion/react'
import { ChevronRight, Share, X, MessageCircle, Flame, Snowflake } from 'lucide-react'
import { streakOf } from '../../lib/streak'
import { db } from '../../db/db'
import { getActiveSession, startSession } from '../../db/sessions'
import type { FoodEntry, Routine } from '../../db/types'
import { IconButton, Page, PressCard, ui, cx } from '../../components/ui'
import { Num, Reveal } from '../../components/motion'
import { addDays, dayKey, fmtDate, startOfWeek } from '../../lib/date'
import { sessionDuration, sessionsByDay, fmtNumber } from '../../lib/stats'
import { saveSettings, useSettings } from '../../lib/settings'
import { saveProfile, totals, useTargets } from '../../lib/profile'
import DailyChecklist from './DailyChecklist'
import Journal from './Journal'
import { stepsKcal, useJournal } from '../../lib/journal'
import { workoutKcal } from '../../lib/plan'
import { isIOS, isStandalone } from '../../lib/platform'
import { weightTrend } from '../../lib/trend'
import QuickLog from '../food/QuickLog'
import st from './Today.module.css'

const LETTERS = ['M', 'T', 'W', 'T', 'F', 'S', 'S']

const estimateMinutes = (r: Routine) => Math.max(10, Math.round(r.items.reduce((n, it) => n + it.sets * (45 + it.rest), 0) / 60 / 5) * 5)

// ring around a day circle, filled by how much of the calorie target was eaten
function DayRing({ frac, over }: { frac: number; over: boolean }) {
  const r = 19
  const c = 2 * Math.PI * r
  return (
    <svg className={st.ring} viewBox="0 0 44 44">
      <circle cx="22" cy="22" r={r} className={st.ringTrack} />
      {frac > 0 && (
        <motion.circle
          cx="22"
          cy="22"
          r={r}
          className={over ? st.ringOver : st.ringFill}
          strokeDasharray={c}
          initial={{ strokeDashoffset: c }}
          animate={{ strokeDashoffset: c * (1 - Math.min(1, frac)) }}
          transition={{ type: 'spring', stiffness: 60, damping: 18 }}
        />
      )}
    </svg>
  )
}

// smooth line through points, so the trend reads like a curve not a zigzag
const smooth = (p: [number, number][]) =>
  p
    .map(([x, y], i) => {
      if (!i) return `M${x.toFixed(1)} ${y.toFixed(1)}`
      const [x0, y0] = p[i - 1]
      const cx = (x0 + x) / 2
      return `C${cx.toFixed(1)} ${y0.toFixed(1)} ${cx.toFixed(1)} ${y.toFixed(1)} ${x.toFixed(1)} ${y.toFixed(1)}`
    })
    .join(' ')

function Spark({ pts, goal }: { pts: { at: number; lbs: number; trend: number }[]; goal: number }) {
  if (pts.length < 2) return <div className={st.sparkEmpty}>Weigh in a few mornings to see your trend</div>
  const vals = pts.flatMap((p) => [p.lbs, p.trend])
  const lo = Math.min(...vals) - 0.8
  const hi = Math.max(...vals) + 0.8
  const showGoal = goal >= lo && goal <= hi
  const W = 320
  const H = 110
  const t0 = pts[0].at
  const t1 = pts[pts.length - 1].at
  const x = (t: number) => 6 + ((t - t0) / Math.max(1, t1 - t0)) * (W - 18)
  const y = (v: number) => 8 + (1 - (v - lo) / (hi - lo)) * (H - 16)
  const line = smooth(pts.map((p) => [x(p.at), y(p.trend)]))
  const last = pts[pts.length - 1]
  return (
    <svg className={st.spark} viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Weight trend">
      <defs>
        <linearGradient id="sparkFill" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ff7a45" stopOpacity="0.28" />
          <stop offset="1" stopColor="#ff7a45" stopOpacity="0" />
        </linearGradient>
      </defs>
      {[0.25, 0.5, 0.75].map((f) => (
        <line key={f} x1="0" x2={W} y1={H * f} y2={H * f} className={st.grid} />
      ))}
      {showGoal && (
        <>
          <line x1="0" x2={W} y1={y(goal)} y2={y(goal)} className={st.goalLine} />
          <text x={W - 4} y={y(goal) - 5} textAnchor="end" className={st.goalText}>
            goal
          </text>
        </>
      )}
      <path d={`${line} L${x(last.at)} ${H} L${x(t0)} ${H}Z`} fill="url(#sparkFill)" />
      {pts.map((p) => (
        <circle key={p.at} cx={x(p.at)} cy={y(p.lbs)} r="2.4" className={st.raw} />
      ))}
      <motion.path d={line} className={st.sparkLine} initial={{ pathLength: 0 }} whileInView={{ pathLength: 1 }} viewport={{ once: true }} transition={{ duration: 1.2, ease: [0.22, 1, 0.36, 1] }} />
      <circle cx={x(last.at)} cy={y(last.trend)} r="9" className={st.sparkHalo} />
      <circle cx={x(last.at)} cy={y(last.trend)} r="4.5" className={st.sparkDot} />
    </svg>
  )
}

export default function TodayPage() {
  const nav = useNavigate()
  const settings = useSettings()
  const { profile, weight, t } = useTargets()
  const today = dayKey()
  const [sel, setSel] = useState(today)
  const monday = startOfWeek()
  const week = useMemo(() => Array.from({ length: 7 }, (_, i) => addDays(monday, i)), [monday.getTime()])
  const wk0 = dayKey(week[0])
  const wk6 = dayKey(week[6])

  const routines = useLiveQuery(() => db.routines.orderBy('order').toArray(), [])
  const sessions = useLiveQuery(() => db.sessions.where('status').equals('done').toArray(), [])
  const active = useLiveQuery(() => getActiveSession(), [])
  const weekFood = useLiveQuery(() => db.food.where('date').between(wk0, wk6, true, true).toArray(), [wk0, wk6])
  const weekWater = useLiveQuery(() => db.water.where('date').between(wk0, wk6, true, true).toArray(), [wk0, wk6])
  const weights = useLiveQuery(() => db.weights.orderBy('date').toArray(), [])
  // dates with any food logged, for the streak and the weekly check-in
  const logged = useLiveQuery(async () => {
    const from = dayKey(addDays(new Date(), -120))
    const rows = await db.food.where('date').aboveOrEqual(from).toArray()
    return rows
  }, [])
  // reminders prompt state, read before any early return
  const remState = useLiveQuery(async () => ({ on: (await loadReminders()).on, asked: !!(await db.kv.get('remAsked')) }), [])
  const journal = useJournal()
  const checkinAt = useLiveQuery(async () => ((await db.kv.get('checkinAt'))?.value as number | undefined) ?? 0, [])

  const byDay = useMemo(() => sessionsByDay(sessions ?? []), [sessions])
  const foodBy = useMemo(() => {
    const m = new Map<string, FoodEntry[]>()
    for (const f of weekFood ?? []) m.set(f.date, [...(m.get(f.date) ?? []), f])
    return m
  }, [weekFood])

  if (!profile || !t || !weight) return null

  const isToday = sel === today
  const selDate = new Date(sel + 'T12:00')
  const tot = totals(foodBy.get(sel) ?? [])
  const ml = weekWater?.find((w) => w.date === sel)?.ml ?? 0
  const done = byDay.get(sel) ?? []
  const stepsToday = journal?.[sel]?.steps ?? 0
  // Apple Watch active energy already includes walks and workouts, so it wins when present
  const activeToday = journal?.[sel]?.active
  const burned = activeToday ? Math.round(activeToday) : workoutKcal(done.reduce((n, s) => n + sessionDuration(s), 0) / 60, weight) + stepsKcal(stepsToday, weight)
  const left = Math.round(t.kcal - tot.kcal)

  // same smoothed trend as Report, last 60 days
  const trend = weightTrend(weights ?? []).filter((p) => p.at >= addDays(new Date(), -60).getTime())
  const shown = trend.length ? Math.round(trend[trend.length - 1].trend * 10) / 10 : weight
  const lost = Math.round((profile.startWeightLbs - shown) * 10) / 10
  const goalPct = Math.max(0, Math.min(1, (profile.startWeightLbs - shown) / Math.max(0.1, profile.startWeightLbs - profile.goalWeightLbs)))
  const toGo = Math.max(0, Math.round((shown - profile.goalWeightLbs) * 10) / 10)
  const eta = toGo > 0 ? addDays(new Date(), Math.ceil((toGo / profile.paceLbs) * 7)) : null

  // any log counts, today doesn't break it until the day is over
  const days = new Set((logged ?? []).map((f) => f.date))
  const { n: streak, frozen } = streakOf(days)

  // weekly check-in once the plan is a week old
  const weekAgo = addDays(new Date(), -7).getTime()
  const showCheckin = profile.createdAt < weekAgo && (checkinAt ?? 0) < weekAgo
  const last7 = (logged ?? []).filter((f) => f.date >= dayKey(addDays(new Date(), -7)) && f.date < today)
  const perDay = new Map<string, number>()
  for (const f of last7) perDay.set(f.date, (perDay.get(f.date) ?? 0) + f.kcal * f.servings)
  const avgKcal = perDay.size ? Math.round([...perDay.values()].reduce((a, b) => a + b, 0) / perDay.size) : null
  const trendAll = weightTrend(weights ?? [])
  const tWeek = trendAll.filter((p) => p.at >= weekAgo)
  const weekChange = tWeek.length > 1 ? Math.round((tWeek[tWeek.length - 1].trend - tWeek[0].trend) * 10) / 10 : null
  const weekWorkouts = (sessions ?? []).filter((x) => x.startedAt >= weekAgo).length
  const verdict =
    weekChange === null
      ? 'Weigh in a few mornings this week so the next check-in can show your trend.'
      : -weekChange >= profile.paceLbs * 0.7
        ? 'Right on pace. Keep the same targets.'
        : weekChange < 0
          ? 'Moving, a bit slower than planned. One week is noisy, so keep going and see next week.'
          : avgKcal && avgKcal > t.kcal + 150
            ? `The trend went up. You averaged about ${fmtNumber(avgKcal - t.kcal)} over target, so that is the first thing to tighten.`
            : 'The trend went up even though intake looks on target. Water and salt can do that, give it another week.'
  // suggest a small target change only when intake was on target and the trend still missed
  const onTarget = avgKcal !== null && perDay.size >= 5 && Math.abs(avgKcal - t.kcal) <= 150
  const adjust = weekChange === null || !onTarget ? 0 : weekChange > -profile.paceLbs * 0.4 ? -100 : -weekChange > profile.paceLbs * 1.6 ? 100 : 0
  const applyAdjust = async () => {
    await saveProfile({ ...profile, tdeeOverride: t.tdee + adjust })
    doneCheckin()
  }
  // ask once for reminders, only where the phone can show them
  const remAsk = !!remState && !remState.on && !remState.asked && pushSupported() && !needsInstall() && typeof Notification !== 'undefined' && Notification.permission !== 'denied'
  const doneCheckin = () => db.kv.put({ key: 'checkinAt', value: Date.now() })

  const todayRoutine = routines?.find((r) => r.days.includes(new Date().getDay()))
  const todays = byDay.get(today) ?? []
  const start = async (r: Routine) => {
    await startSession(r)
    nav('/workout')
  }
  const showInstall = isIOS() && !isStandalone() && !settings.installHintDismissed

  const bars = [
    { label: 'Protein', now: Math.round(tot.protein), goal: t.protein, unit: 'g' },
    { label: 'Water', now: Math.round(ml / 100) / 10, goal: Math.round(t.waterMl / 100) / 10, unit: 'L' },
    { label: 'Burned', now: burned, goal: 0, unit: 'kcal' },
  ]

  return (
    <Page tone="dusk">
      <div className={st.top}>
        <div>
          <div className={st.date}>{fmtDate(new Date(), { weekday: 'long', month: 'long', day: 'numeric' })}</div>
          <div className={st.hi}>Hi {settings.name || 'there'}</div>
          {streak >= 2 && (
            <div className={st.streak}>
              <Flame size={14} /> {streak} days logged in a row
              {frozen > 0 && (
                <span className={st.freeze} title="A missed day was covered">
                  <Snowflake size={12} /> {frozen} saved
                </span>
              )}
            </div>
          )}
        </div>
        <div className={st.topBtns}>
          <IconButton aria-label="Ask the coach" onClick={() => nav('/coach')}>
            <MessageCircle size={19} />
          </IconButton>
          <IconButton aria-label="Settings" onClick={() => nav('/settings')} className={st.avatar}>
            {(settings.name || '?')[0].toUpperCase()}
          </IconButton>
        </div>
      </div>

      <Reveal i={0} className={st.week}>
        {week.map((d, i) => {
          const k = dayKey(d)
          const kcal = totals(foodBy.get(k) ?? []).kcal
          const future = k > today
          return (
            <button key={k} className={st.day} disabled={future} onClick={() => setSel(k)} aria-pressed={sel === k} aria-label={fmtDate(d, { weekday: 'long' })}>
              <span className={st.dayLetter}>{LETTERS[i]}</span>
              <span className={cx(st.dayCircle, sel === k && st.daySel, k === today && st.dayToday)}>
                {!future && <DayRing frac={kcal / t.kcal} over={kcal > t.kcal * 1.05} />}
                <span className={st.dayNum}>{d.getDate()}</span>
                {byDay.has(k) && <span className={st.dayDot} />}
              </span>
            </button>
          )
        })}
      </Reveal>

      <Reveal i={1} className={st.hero}>
        <div className={st.heroNum}>
          <Num value={isToday ? Math.abs(left) : Math.round(tot.kcal)} format={(n) => fmtNumber(Math.round(n))} />
        </div>
        <div className={st.heroLabel}>{isToday ? (left >= 0 ? 'calories left today' : 'calories over today') : `calories on ${fmtDate(selDate, { weekday: 'long' })}`}</div>
        <div className={st.heroSub}>
          {fmtNumber(Math.round(tot.kcal))} eaten of {fmtNumber(t.kcal)}
        </div>
      </Reveal>

      <Reveal i={2} className={st.bars}>
        {bars.map((b) => (
          <div key={b.label} className={st.bar}>
            <div className={st.barTop}>
              <span>{b.label}</span>
            </div>
            <div className={st.barVal}>
              {b.now}
              <span>{b.goal ? ` / ${b.goal} ${b.unit}` : ` ${b.unit}`}</span>
            </div>
            <div className={st.barTrack}>
              <motion.div
                className={st.barFill}
                initial={{ scaleX: 0 }}
                animate={{ scaleX: b.goal ? Math.min(1, b.now / b.goal) : b.now > 0 ? 1 : 0 }}
                transition={{ type: 'spring', stiffness: 70, damping: 18 }}
              />
            </div>
          </div>
        ))}
      </Reveal>

      {isToday && <Journal date={today} />}

      {isToday && (
        <DailyChecklist
          weighed={!!weights?.some((w) => w.date === today)}
          meals={new Set((foodBy.get(today) ?? []).map((f) => f.meal)).size}
          protein={tot.protein}
          proteinGoal={t.protein}
          water={ml}
          waterGoal={t.waterMl}
          workoutDay={!!todayRoutine}
          workedOut={todays.length > 0}
        />
      )}

      {remAsk && isToday && (
        <Reveal i={3} className={cx(ui.card, st.checkin)}>
          <div className={st.ciHead}>
            <b>Turn on reminders</b>
            <button type="button" aria-label="Not now" onClick={() => db.kv.put({ key: 'remAsked', value: Date.now() })}>
              <X size={16} />
            </button>
          </div>
          <p style={{ marginTop: 8 }}>A nudge for meals, water, weigh-ins and workouts, at sensible times. Or tell the coach your schedule and it will plan them around it.</p>
          <div className={st.ciBtns}>
            <button
              type="button"
              onClick={async () => {
                try {
                  await enableReminders(await loadReminders(), settings.waterGoalMl)
                } catch {
                  // permission refused, the card goes away either way
                }
                db.kv.put({ key: 'remAsked', value: Date.now() })
              }}
            >
              Turn on
            </button>
            <button
              type="button"
              onClick={() => {
                sessionStorage.setItem('coachDraft', 'Set up my reminders. My schedule: ')
                sessionStorage.removeItem('coachChat')
                nav('/coach')
              }}
            >
              Plan with the coach
            </button>
          </div>
        </Reveal>
      )}

      {showCheckin && isToday && (
        <Reveal i={3} className={cx(ui.card, st.checkin)}>
          <div className={st.ciHead}>
            <b>Your week</b>
            <button type="button" aria-label="Dismiss check-in" onClick={doneCheckin}>
              <X size={16} />
            </button>
          </div>
          <div className={st.ciStats}>
            <div>
              <b className="num">{weekChange === null ? '—' : `${weekChange > 0 ? '+' : ''}${weekChange}`}</b>
              <span>lb trend</span>
            </div>
            <div>
              <b className="num">{avgKcal ? fmtNumber(avgKcal) : '—'}</b>
              <span>avg kcal</span>
            </div>
            <div>
              <b className="num">
                {weekWorkouts}/{settings.weeklyGoal}
              </b>
              <span>workouts</span>
            </div>
          </div>
          <p>{verdict}</p>
          {adjust !== 0 && (
            <button type="button" className={st.adjust} onClick={applyAdjust}>
              {adjust < 0 ? `Lower my target to ${fmtNumber(t.kcal - 100)} kcal` : `Raise my target to ${fmtNumber(t.kcal + 100)} kcal, I'm losing faster than planned`}
            </button>
          )}
          <div className={st.ciBtns}>
            <button
              type="button"
              onClick={() => {
                sessionStorage.setItem('coachDraft', `How did my week go? Trend ${weekChange ?? 'unknown'} lb, average ${avgKcal ?? 'unknown'} kcal, ${weekWorkouts} workouts. What should I change?`)
                sessionStorage.removeItem('coachChat')
                doneCheckin()
                nav('/coach')
              }}
            >
              Talk it over with the coach
            </button>
            <button type="button" onClick={doneCheckin}>
              Got it
            </button>
          </div>
        </Reveal>
      )}

      {isToday && (
        <Reveal i={3} className={st.log}>
          <QuickLog date={today} onSearch={() => nav('/food')} />
        </Reveal>
      )}

      {showInstall && (
        <Reveal i={3} className={cx(ui.card, st.install)}>
          <div style={{ minWidth: 0 }}>
            <div style={{ fontWeight: 600, marginBottom: 4 }}>Add FitApp to your Home Screen</div>
            <div className={ui.small} style={{ color: 'var(--text-2)' }}>
              Tap <Share size={14} style={{ display: 'inline', verticalAlign: '-2px' }} /> Share, then Add to Home Screen. Reminders only work from there.
            </div>
          </div>
          <IconButton plain aria-label="Dismiss" onClick={() => saveSettings({ installHintDismissed: true })}>
            <X size={18} />
          </IconButton>
        </Reveal>
      )}

      {active && (
        <Reveal i={3}>
          <Link to="/workout" className={cx(ui.card, st.resume)}>
            <span className={st.liveDot} />
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontWeight: 600 }}>Workout in progress</div>
              <div className={ui.rowSub}>{active.name}</div>
            </div>
            <ChevronRight size={20} />
          </Link>
        </Reveal>
      )}

      <Reveal i={4}>
        <PressCard className={st.trend} onClick={() => nav('/progress')}>
          <div className={st.trendHead}>
            <div>
              <div className={st.cardLabel}>Weight</div>
              <div className={st.trendNum}>
                {shown}
                <span> lbs</span>
              </div>
            </div>
            <div className={st.trendSide}>
              <div className={lost > 0 ? st.downPill : st.flatPill}>{lost > 0 ? `↓ ${lost} lbs` : 'No change yet'}</div>
              <div className={st.muted}>since you started</div>
            </div>
          </div>
          <Spark pts={trend} goal={profile.goalWeightLbs} />
          <div className={st.goalBar}>
            <motion.i initial={{ width: 0 }} whileInView={{ width: `${Math.round(goalPct * 100)}%` }} viewport={{ once: true }} transition={{ type: 'spring', stiffness: 60, damping: 16 }} />
          </div>
          <div className={st.trendFoot}>
            <span>
              <b>{Math.round(goalPct * 100)}%</b> of the way to {profile.goalWeightLbs} lbs
            </span>
            <span>{eta ? `around ${fmtDate(eta, { month: 'short', day: 'numeric' })}` : 'reached'}</span>
          </div>
        </PressCard>
      </Reveal>

      <Reveal i={5}>
        <PressCard
          className={st.next}
          onClick={() => (todays.length ? nav(`/progress/session/${todays[todays.length - 1].id}`) : todayRoutine && !active ? start(todayRoutine) : nav('/train'))}
        >
          <div style={{ minWidth: 0 }}>
            <div className={st.cardLabel}>Today’s workout</div>
            <div className={st.nextTitle}>{todays.length ? 'Done' : todayRoutine ? todayRoutine.name : 'Rest day'}</div>
            <div className={ui.rowSub} style={{ whiteSpace: 'normal' }}>
              {todays.length
                ? `${todays[todays.length - 1].name}, about ${workoutKcal(todays.reduce((n, s) => n + sessionDuration(s), 0) / 60, weight)} kcal`
                : todayRoutine
                  ? `${todayRoutine.items.length} exercises, about ${estimateMinutes(todayRoutine)} min`
                  : 'A 30 minute walk burns about 150 kcal'}
            </div>
          </div>
          <span className={st.whitePill}>{todays.length ? 'View' : todayRoutine ? 'Start' : 'Train'}</span>
        </PressCard>
      </Reveal>
    </Page>
  )
}
