import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { Check, ChevronRight, Droplet, Minus, Plus, Scale, Share, Target, User, X } from 'lucide-react'
import { db } from '../../db/db'
import { getExercise } from '../../db/exercises'
import { getActiveSession, startSession } from '../../db/sessions'
import type { Routine } from '../../db/types'
import { Button, Header, IconButton, Page, Ring, Section, ui, cx } from '../../components/ui'
import { DotCalendar } from '../../components/charts'
import WeightSheet from '../../components/WeightSheet'
import { addDays, dayKey, fmtDate, fmtMinutes, relativeDay, startOfWeek, WEEKDAYS_LONG } from '../../lib/date'
import { sessionDuration, sessionVolume, sessionsByDay, weekSummary, fmtNumber } from '../../lib/stats'
import { saveSettings, useSettings } from '../../lib/settings'
import { isIOS, isStandalone } from '../../lib/platform'
import st from './Today.module.css'

const estimateMinutes = (r: Routine) =>
  Math.max(10, Math.round(r.items.reduce((n, it) => n + it.sets * (45 + it.rest), 0) / 60 / 5) * 5)

const greeting = () => {
  const h = new Date().getHours()
  return h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening'
}

export default function TodayPage() {
  const nav = useNavigate()
  const settings = useSettings()
  const routines = useLiveQuery(() => db.routines.orderBy('order').toArray(), [])
  const sessions = useLiveQuery(() => db.sessions.where('status').equals('done').toArray(), [])
  const active = useLiveQuery(() => getActiveSession(), [])
  const water = useLiveQuery(() => db.water.get(dayKey()), [])
  const lastWeight = useLiveQuery(() => db.weights.orderBy('at').last(), [])
  const [weightOpen, setWeightOpen] = useState(false)

  const today = new Date()
  const dow = today.getDay()
  const byDay = useMemo(() => sessionsByDay(sessions ?? []), [sessions])
  const week = weekSummary(sessions ?? [])
  const todays = byDay.get(dayKey()) ?? []
  const todayRoutine = routines?.find((r) => r.days.includes(dow))
  const nextRoutine = useMemo(() => {
    if (!routines?.length) return null
    for (let i = 1; i <= 7; i++) {
      const d = (dow + i) % 7
      const r = routines.find((x) => x.days.includes(d))
      if (r) return { routine: r, day: i === 1 ? 'Tomorrow' : WEEKDAYS_LONG[d] }
    }
    return null
  }, [routines, dow])

  const ws = startOfWeek()
  const weekDays = Array.from({ length: 7 }, (_, i) => addDays(ws, i))
  const activeDays = useMemo(() => new Set(byDay.keys()), [byDay])

  const ml = water?.ml ?? 0
  const glasses = Math.round(ml / settings.glassMl)
  const goalGlasses = Math.max(1, Math.round(settings.waterGoalMl / settings.glassMl))
  const addWater = async (delta: number) => {
    const next = Math.max(0, ml + delta * settings.glassMl)
    await db.water.put({ date: dayKey(), ml: next })
  }

  const start = async (r: Routine | null) => {
    await startSession(r)
    nav('/workout')
  }

  const remaining = Math.max(0, settings.weeklyGoal - week.count)
  const summary =
    week.count === 0
      ? `A fresh week. ${settings.weeklyGoal} workouts is the goal.`
      : remaining === 0
        ? `Weekly goal reached with ${week.count} workouts. Nice consistency.`
        : `${week.count} of ${settings.weeklyGoal} workouts done this week. ${remaining} to go.`

  const showInstall = isIOS() && !isStandalone() && !settings.installHintDismissed

  return (
    <Page glow="radial-gradient(120% 70% at 85% -10%, rgba(255,122,69,0.16), transparent 60%)">
      <Header
        eyebrow={fmtDate(today, { weekday: 'long', month: 'long', day: 'numeric' })}
        title={settings.name ? `${greeting()}, ${settings.name}` : greeting()}
        actions={
          <IconButton aria-label="Settings" onClick={() => nav('/settings')}>
            {settings.name ? <span style={{ fontWeight: 600 }}>{settings.name[0].toUpperCase()}</span> : <User size={20} />}
          </IconButton>
        }
      />
      <p className={st.summary}>{summary}</p>

      {showInstall && (
        <div className={cx(ui.card, st.install)}>
          <div style={{ minWidth: 0 }}>
            <div style={{ fontWeight: 600, marginBottom: 4 }}>Install FitApp</div>
            <div className={ui.small} style={{ color: 'var(--text-2)' }}>
              Tap <Share size={14} style={{ display: 'inline', verticalAlign: '-2px' }} /> Share, then <b>Add to Home Screen</b>. Data saved here in
              Safari stays separate from the installed app, so install first.
            </div>
          </div>
          <IconButton plain aria-label="Dismiss" onClick={() => saveSettings({ installHintDismissed: true })}>
            <X size={18} />
          </IconButton>
        </div>
      )}

      {active && (
        <Link to="/workout" className={cx(ui.card, ui.cardPress, st.resume)}>
          <span className={st.liveDot} />
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontWeight: 600 }}>Workout in progress</div>
            <div className={ui.rowSub}>{active.name}</div>
          </div>
          <ChevronRight size={20} />
        </Link>
      )}

      <div className={st.week}>
        {weekDays.map((d) => {
          const k = dayKey(d)
          const done = activeDays.has(k)
          const isToday = k === dayKey()
          const planned = routines?.some((r) => r.days.includes(d.getDay()))
          return (
            <div key={k} className={st.day}>
              <span className={cx(st.dayName, isToday && st.dayNameOn)}>{fmtDate(d, { weekday: 'narrow' })}</span>
              <span className={st.dayCircle} data-done={done || undefined} data-today={isToday || undefined}>
                {done ? <Check size={15} strokeWidth={2.6} /> : d.getDate()}
              </span>
              <span className={st.planDot} style={{ opacity: planned && !done ? 1 : 0 }} />
            </div>
          )
        })}
      </div>

      {/* today's workout */}
      <div className={cx(ui.card, st.hero)}>
        {todays.length > 0 ? (
          <>
            <div className={ui.label}>
              <Check size={15} /> Done today
            </div>
            <div className={st.heroTitle}>{todays[todays.length - 1].name}</div>
            <div className={st.heroStats}>
              <div>
                <div className={cx(st.heroNum, 'num')}>{fmtMinutes(todays.reduce((n, s) => n + sessionDuration(s), 0))}</div>
                <div className={ui.rowSub}>Duration</div>
              </div>
              <div>
                <div className={cx(st.heroNum, 'num')}>
                  {fmtNumber(todays.reduce((n, s) => n + sessionVolume(s), 0))}
                  <span className={ui.unit}>lbs</span>
                </div>
                <div className={ui.rowSub}>Volume</div>
              </div>
            </div>
            <Button variant="secondary" block onClick={() => nav(`/progress/session/${todays[todays.length - 1].id}`)}>
              View summary
            </Button>
          </>
        ) : todayRoutine ? (
          <>
            <div className={ui.label}>Today’s workout</div>
            <div className={st.heroTitle}>{todayRoutine.name}</div>
            <div className={ui.rowSub} style={{ marginBottom: 16 }}>
              {todayRoutine.items.length} exercises · about {estimateMinutes(todayRoutine)} min
            </div>
            <div className={st.heroList}>
              {todayRoutine.items.slice(0, 4).map((it, i) => (
                <span key={i}>{getExercise(it.exerciseId)?.name}</span>
              ))}
              {todayRoutine.items.length > 4 && <span>+{todayRoutine.items.length - 4} more</span>}
            </div>
            <Button variant="accent" block onClick={() => start(todayRoutine)} disabled={!!active}>
              Start workout
            </Button>
          </>
        ) : (
          <>
            <div className={ui.label}>Rest day</div>
            <div className={st.heroTitle}>Recover and move lightly</div>
            <div className={ui.rowSub} style={{ marginBottom: 16 }}>
              {nextRoutine ? `Next up: ${nextRoutine.routine.name}, ${nextRoutine.day}` : 'No routines scheduled yet'}
            </div>
            <Button variant="secondary" block onClick={() => nav('/train')}>
              Choose a workout
            </Button>
          </>
        )}
      </div>

      <div className={ui.grid2} style={{ marginTop: 12 }}>
        <button type="button" className={cx(ui.card, ui.cardPress, st.tile)} onClick={() => nav('/progress')}>
          <div className={ui.label}>
            <Target size={15} /> This week
          </div>
          <Ring value={week.count / settings.weeklyGoal} size={66} stroke={5} color="var(--accent)">
            <span className="num" style={{ fontSize: 22, fontWeight: 600 }}>
              {week.count}
            </span>
          </Ring>
          <div>
            <div className={st.tileTitle}>
              {week.count} of {settings.weeklyGoal} workouts
            </div>
            <div className={ui.rowSub}>{week.seconds ? `${fmtMinutes(week.seconds)} trained` : 'Nothing logged yet'}</div>
          </div>
        </button>
        <button type="button" className={cx(ui.card, ui.cardPress, st.tile)} onClick={() => setWeightOpen(true)}>
          <div className={ui.label}>
            <Scale size={15} /> Body weight
          </div>
          <div className={cx(ui.big, 'num')} style={{ fontSize: 38 }}>
            {lastWeight ? (
              <>
                {lastWeight.lbs}
                <span className={ui.unit}>lbs</span>
              </>
            ) : (
              <span style={{ color: 'var(--text-3)' }}>—</span>
            )}
          </div>
          <div>
            <div className={st.tileTitle}>{lastWeight ? 'Last logged' : 'Tap to log'}</div>
            <div className={ui.rowSub}>{lastWeight ? relativeDay(lastWeight.at) : 'Track the weekly trend'}</div>
          </div>
        </button>
      </div>

      <div className={cx(ui.card, st.water)} style={{ marginTop: 12 }}>
        <div className={st.waterHead}>
          <div style={{ minWidth: 0 }}>
            <div className={ui.label}>
              <Droplet size={15} color="var(--water)" /> Water
            </div>
            <div className="num" style={{ fontSize: 28, fontWeight: 600, letterSpacing: '-0.03em', marginTop: 6 }}>
              {fmtNumber(ml)}
              <span className={ui.unit}>/ {fmtNumber(settings.waterGoalMl)} ml</span>
            </div>
          </div>
          <div className={st.waterBtns}>
            <IconButton aria-label="Remove a glass" onClick={() => addWater(-1)} disabled={ml === 0}>
              <Minus size={18} />
            </IconButton>
            <IconButton aria-label="Add a glass" onClick={() => addWater(1)} style={{ background: 'var(--water-soft)', color: 'var(--water)' }}>
              <Plus size={18} />
            </IconButton>
          </div>
        </div>
        <div className={st.glasses} aria-label={`${glasses} of ${goalGlasses} glasses`}>
          {Array.from({ length: goalGlasses }, (_, i) => (
            <span key={i} data-on={i < glasses || undefined} />
          ))}
        </div>
      </div>

      <Section title="Consistency" link={<Link to="/progress">See progress</Link>}>
        <div className={ui.card}>
          <DotCalendar active={activeDays} />
          <div className={st.calFoot}>
            <span className={ui.muted}>
              {(() => {
                const from = new Date(today.getFullYear(), today.getMonth() - 2, 1).getTime()
                const n = (sessions ?? []).filter((s) => s.startedAt >= from).length
                return `${n} workout${n === 1 ? '' : 's'} in the last 3 months`
              })()}
            </span>
          </div>
        </div>
      </Section>

      <WeightSheet open={weightOpen} onClose={() => setWeightOpen(false)} last={lastWeight?.lbs} />
    </Page>
  )
}
