import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { motion } from 'motion/react'
import { ChevronRight, Share, X, MessageCircle } from 'lucide-react'
import { db } from '../../db/db'
import { getActiveSession, startSession } from '../../db/sessions'
import type { FoodEntry, Routine } from '../../db/types'
import { IconButton, Page, PressCard, ui, cx } from '../../components/ui'
import { Num, Reveal } from '../../components/motion'
import { addDays, dayKey, fmtDate, startOfWeek } from '../../lib/date'
import { sessionDuration, sessionsByDay, fmtNumber } from '../../lib/stats'
import { saveSettings, useSettings } from '../../lib/settings'
import { totals, useTargets } from '../../lib/profile'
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

function Spark({ pts, goal }: { pts: number[]; goal: number }) {
  if (pts.length < 2) return <div className={st.sparkEmpty}>Weigh in a few mornings to see your trend</div>
  // fit to the data so small drops are visible, goal line only when in range
  const lo = Math.min(...pts) - 0.6
  const hi = Math.max(...pts) + 0.6
  const showGoal = goal >= lo
  const W = 300
  const H = 84
  const x = (i: number) => (i / (pts.length - 1)) * W
  const y = (v: number) => 6 + (1 - (v - lo) / (hi - lo)) * (H - 12)
  const d = pts.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(v).toFixed(1)}`).join(' ')
  return (
    <svg className={st.spark} viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none">
      <defs>
        <linearGradient id="sparkFill" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ff7a45" stopOpacity="0.35" />
          <stop offset="1" stopColor="#ff7a45" stopOpacity="0" />
        </linearGradient>
      </defs>
      {showGoal && <line x1="0" x2={W} y1={y(goal)} y2={y(goal)} className={st.goalLine} />}
      <path d={`${d} L${W} ${H} L0 ${H}Z`} fill="url(#sparkFill)" />
      <motion.path
        d={d}
        className={st.sparkLine}
        initial={{ pathLength: 0 }}
        whileInView={{ pathLength: 1 }}
        viewport={{ once: true }}
        transition={{ duration: 1.2, ease: [0.22, 1, 0.36, 1] }}
      />
      <circle cx={W} cy={y(pts[pts.length - 1])} r="4.5" className={st.sparkDot} />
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
  const burned = workoutKcal(done.reduce((n, s) => n + sessionDuration(s), 0) / 60, weight)
  const left = Math.round(t.kcal - tot.kcal)

  // same smoothed trend as Report, last 60 days
  const trend = weightTrend(weights ?? []).filter((p) => p.at >= addDays(new Date(), -60).getTime())
  const pts = trend.map((p) => p.trend)
  const shown = pts.length ? Math.round(pts[pts.length - 1] * 10) / 10 : weight
  const lost = Math.round((profile.startWeightLbs - shown) * 10) / 10
  const toGo = Math.max(0, Math.round((shown - profile.goalWeightLbs) * 10) / 10)
  const eta = toGo > 0 ? addDays(new Date(), Math.ceil((toGo / profile.paceLbs) * 7)) : null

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
              <div className={lost > 0 ? st.down : undefined}>{lost > 0 ? `−${lost} lbs` : 'No change yet'}</div>
              <div className={st.muted}>since you started</div>
            </div>
          </div>
          <Spark pts={pts} goal={profile.goalWeightLbs} />
          <div className={st.trendFoot}>
            <span>Goal {profile.goalWeightLbs} lbs</span>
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
