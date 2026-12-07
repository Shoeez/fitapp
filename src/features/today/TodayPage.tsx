import { useMemo } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { motion } from 'motion/react'
import { ChevronRight, Dumbbell, Plus, Share, X } from 'lucide-react'
import { db } from '../../db/db'
import { getActiveSession, startSession } from '../../db/sessions'
import type { Routine } from '../../db/types'
import { IconButton, Page, PressCard, ui, cx } from '../../components/ui'
import Body, { type Region } from '../../components/Body'
import { Num } from '../../components/motion'
import { DAY, dayKey, startOfDay } from '../../lib/date'
import { sessionDuration, sessionsByDay, weekSummary, fmtNumber } from '../../lib/stats'
import { saveSettings, useSettings } from '../../lib/settings'
import { totals, useDayFood, useTargets } from '../../lib/profile'
import { workoutKcal } from '../../lib/plan'
import { todayInsight } from '../../lib/insights'
import { isIOS, isStandalone } from '../../lib/platform'
import st from './Today.module.css'

const REGION_LABEL: Record<Region, string> = { face: 'Face', chest: 'Chest', belly: 'Belly', arms: 'Arms', thighs: 'Thighs', full: 'Whole body' }

const estimateMinutes = (r: Routine) => Math.max(10, Math.round(r.items.reduce((n, it) => n + it.sets * (45 + it.rest), 0) / 60 / 5) * 5)

export default function TodayPage() {
  const nav = useNavigate()
  const settings = useSettings()
  const { profile, weight, t } = useTargets()
  const routines = useLiveQuery(() => db.routines.orderBy('order').toArray(), [])
  const sessions = useLiveQuery(() => db.sessions.where('status').equals('done').toArray(), [])
  const active = useLiveQuery(() => getActiveSession(), [])
  const water = useLiveQuery(() => db.water.get(dayKey()), [])
  const food = useDayFood()

  const now = new Date()
  const hour = now.getHours()
  const byDay = useMemo(() => sessionsByDay(sessions ?? []), [sessions])
  const todays = byDay.get(dayKey()) ?? []
  const tot = totals(food ?? [])
  const ml = water?.ml ?? 0
  const week = weekSummary(sessions ?? [])

  if (!profile || !t || !weight) return null

  const burned = workoutKcal(todays.reduce((n, s) => n + sessionDuration(s), 0) / 60, weight)
  const left = Math.round(t.kcal - tot.kcal)
  const lost = Math.round((profile.startWeightLbs - weight) * 10) / 10
  const totalToLose = Math.max(0.1, profile.startWeightLbs - profile.goalWeightLbs)

  const dow = now.getDay()
  const todayRoutine = routines?.find((r) => r.days.includes(dow))
  const lastSession = (sessions ?? []).reduce((m, s) => Math.max(m, s.startedAt), 0)
  const daysSince = lastSession ? Math.floor((startOfDay().getTime() - startOfDay(lastSession).getTime()) / DAY) : null

  const insight = todayInsight({ p: profile, t, tot, waterMl: ml, hour, daysSinceWorkout: daysSince, weightChange: -lost })

  const regions = (profile.focus ?? []).filter((f): f is Region => ['face', 'chest', 'belly', 'arms', 'thighs'].includes(f))
  if (regions.length === 0) regions.push('belly')
  const progress = Math.max(0, Math.min(1, lost / totalToLose))
  const eatenPct = Math.min(1, tot.kcal / t.kcal)
  const stats = [
    { key: 'protein', label: 'Protein', value: `${Math.round(tot.protein)}`, of: `/ ${t.protein} g`, color: 'var(--protein)', frac: tot.protein / t.protein },
    { key: 'water', label: 'Water', value: (ml / 1000).toFixed(1), of: `/ ${(t.waterMl / 1000).toFixed(1)} L`, color: 'var(--water)', frac: ml / t.waterMl },
    { key: 'weight', label: 'Weight', value: `${weight}`, of: 'lbs', color: 'var(--teal)', frac: progress, note: lost > 0 ? `${lost} down` : undefined },
  ]

  const start = async (r: Routine) => {
    await startSession(r)
    nav('/workout')
  }

  const showInstall = isIOS() && !isStandalone() && !settings.installHintDismissed

  return (
    <Page>
      <header className={st.top}>
        <div style={{ minWidth: 0 }}>
          <div className={st.date}>{now.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })}</div>
          <h1 className={st.title}>{settings.name ? `Hi, ${settings.name}` : 'Today'}</h1>
        </div>
        <IconButton aria-label="Settings" onClick={() => nav('/settings')} className={st.avatar}>
          {(settings.name || '?')[0].toUpperCase()}
        </IconButton>
      </header>

      {showInstall && (
        <div className={cx(ui.card, st.install)}>
          <div style={{ minWidth: 0 }}>
            <div style={{ fontWeight: 600, marginBottom: 4 }}>Install FitApp</div>
            <div className={ui.small} style={{ color: 'var(--text-2)' }}>
              Tap <Share size={14} style={{ display: 'inline', verticalAlign: '-2px' }} /> Share, then <b>Add to Home Screen</b>. Data in Safari stays separate from the installed app.
            </div>
          </div>
          <IconButton plain aria-label="Dismiss" onClick={() => saveSettings({ installHintDismissed: true })}>
            <X size={18} />
          </IconButton>
        </div>
      )}

      {active && (
        <Link to="/workout" className={cx(ui.card, st.resume)}>
          <span className={st.liveDot} />
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontWeight: 600 }}>Workout in progress</div>
            <div className={ui.rowSub}>{active.name}</div>
          </div>
          <ChevronRight size={20} />
        </Link>
      )}

      <section className={st.hero}>
        <div className={st.heroText}>
          <Link to="/food" className={st.kcal}>
            <div className={st.kcalLabel}>{left >= 0 ? 'Calories left' : 'Over target'}</div>
            <div className={cx(st.kcalNum, 'num')}>
              <Num value={Math.abs(left)} />
            </div>
            <div className={st.bar}>
              <motion.span initial={{ scaleX: 0 }} animate={{ scaleX: eatenPct }} transition={{ type: 'spring', bounce: 0, duration: 0.8 }} />
            </div>
            <div className={st.kcalSub}>
              <span className="num">{fmtNumber(Math.round(tot.kcal))}</span> eaten of <span className="num">{fmtNumber(t.kcal)}</span>
            </div>
          </Link>
          <ul className={st.stats}>
            {stats.map((x) => (
              <li key={x.key}>
                <span className={st.statLabel}>
                  <i style={{ background: x.color }} />
                  {x.label}
                </span>
                <span className={st.statVal}>
                  <b className="num">{x.value}</b> {x.of}
                </span>
                {x.note && <span className={st.statNote}>{x.note}</span>}
              </li>
            ))}
          </ul>
        </div>
        <div className={st.figure}>
          <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ type: 'spring', bounce: 0, duration: 0.7 }}>
            <Body sex={profile.sex} regions={regions} color={`color-mix(in srgb, var(--accent) ${Math.round(85 - progress * 50)}%, #bdb7b0)`} />
          </motion.div>
          <div className={st.figureCap}>
            {regions.map((r) => REGION_LABEL[r]).join(' and ')}
            <br />
            <span className="num">{Math.round(progress * 100)}%</span> to goal
          </div>
        </div>
      </section>

      <div className={cx(ui.card, st.insight)}>
        <div className={st.insightTitle}>{insight.title}</div>
        <p className={st.insightBody}>{insight.body}</p>
        {insight.action && (
          <Link to={insight.action.to} className={st.action}>
            {insight.action.label}
            <ChevronRight size={16} />
          </Link>
        )}
      </div>

      <PressCard
        className={st.next}
        onClick={() => (todays.length ? nav(`/progress/session/${todays[todays.length - 1].id}`) : todayRoutine && !active ? start(todayRoutine) : nav('/train'))}
      >
        <span className={st.nextIcon}>
          <Dumbbell size={20} />
        </span>
        <div style={{ minWidth: 0, flex: 1 }}>
          <div className={st.nextTitle}>{todays.length ? 'Workout complete' : todayRoutine ? todayRoutine.name : 'Rest day'}</div>
          <div className={ui.rowSub} style={{ whiteSpace: 'normal' }}>
            {todays.length
              ? `${todays[todays.length - 1].name} · about ${burned} kcal burned`
              : todayRoutine
                ? `${todayRoutine.items.length} exercises · about ${estimateMinutes(todayRoutine)} min`
                : 'A 30 minute walk burns about 150 kcal'}
          </div>
        </div>
        <span className={st.startBtn}>{todays.length ? 'View' : todayRoutine ? 'Start' : 'Train'}</span>
      </PressCard>

      <section className={st.week}>
        <h2 className={st.h2}>This week</h2>
        <div className={cx(ui.card, st.weekCard)}>
          <div className={st.weekRow}>
            <span>Workouts</span>
            <span className="num">
              {week.count} of {settings.weeklyGoal}
            </span>
          </div>
          <div className={st.weekRow}>
            <span>Goal</span>
            <span className="num">
              {profile.goalWeightLbs} lbs · {Math.max(0, Math.round((weight - profile.goalWeightLbs) * 10) / 10)} to go
            </span>
          </div>
          <div className={st.weekRow}>
            <span>Weight change</span>
            <span className="num">{lost > 0 ? `−${lost} lbs` : lost < 0 ? `+${-lost} lbs` : 'No change'}</span>
          </div>
        </div>
      </section>

      <div className={st.quick}>
        {[
          { label: 'Food', to: '/food' },
          { label: 'Water', to: '/food' },
          { label: 'Weight', to: '/progress' },
        ].map((q) => (
          <Link key={q.label} to={q.to} className={st.quickBtn}>
            <Plus size={16} />
            {q.label}
          </Link>
        ))}
      </div>
    </Page>
  )
}
