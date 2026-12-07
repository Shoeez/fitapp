import { useMemo } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { motion } from 'motion/react'
import { ArrowRight, Beef, ChevronRight, Droplet, Flame, Footprints, Plus, Scale, Share, Sparkles, X } from 'lucide-react'
import { db } from '../../db/db'
import { getActiveSession, startSession } from '../../db/sessions'
import type { Routine } from '../../db/types'
import { IconButton, Page, PressCard, ui, cx } from '../../components/ui'
import BodyHub, { type HubNode } from '../../components/BodyHub'
import { REGIONS, bodyLevel, type Region } from '../../components/Body'
import { Num, Reveal } from '../../components/motion'
import { DAY, addDays, dayKey, startOfDay } from '../../lib/date'
import { sessionDuration, sessionsByDay, weekSummary, fmtNumber } from '../../lib/stats'
import { saveSettings, useSettings } from '../../lib/settings'
import { totals, useDayFood, useTargets } from '../../lib/profile'
import { workoutKcal } from '../../lib/plan'
import { dayScore, todayInsight } from '../../lib/insights'
import { isIOS, isStandalone } from '../../lib/platform'
import st from './Today.module.css'

const greeting = () => {
  const h = new Date().getHours()
  return h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening'
}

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
  const since = dayKey(addDays(new Date(), -14))
  const pastFood = useLiveQuery(() => db.food.where('date').between(since, dayKey(), true, false).toArray(), [since])
  const pastWater = useLiveQuery(() => db.water.where('date').between(since, dayKey(), true, false).toArray(), [since])

  const now = new Date()
  const hour = now.getHours()
  const byDay = useMemo(() => sessionsByDay(sessions ?? []), [sessions])
  const todays = byDay.get(dayKey()) ?? []
  const tot = totals(food ?? [])
  const ml = water?.ml ?? 0
  const week = weekSummary(sessions ?? [])

  // score past days to compare today against
  const pastScores = useMemo(() => {
    if (!t || !pastFood) return []
    const days = new Map<string, typeof pastFood>()
    for (const f of pastFood) days.set(f.date, [...(days.get(f.date) ?? []), f])
    return [...days.entries()].map(([k, list]) =>
      dayScore({ t, tot: totals(list), waterMl: pastWater?.find((w) => w.date === k)?.ml ?? 0, trained: byDay.has(k), hour: 22 }),
    )
  }, [t, pastFood, pastWater, byDay])

  if (!profile || !t || !weight) return null

  const burned = workoutKcal(todays.reduce((n, s) => n + sessionDuration(s), 0) / 60, weight)
  const left = Math.round(t.kcal - tot.kcal)
  const lost = Math.round((profile.startWeightLbs - weight) * 10) / 10
  const toGo = Math.max(0, Math.round((weight - profile.goalWeightLbs) * 10) / 10)
  const totalToLose = Math.max(0.1, profile.startWeightLbs - profile.goalWeightLbs)

  const dow = now.getDay()
  const todayRoutine = routines?.find((r) => r.days.includes(dow))
  const lastSession = (sessions ?? []).reduce((m, s) => Math.max(m, s.startedAt), 0)
  const daysSince = lastSession ? Math.floor((startOfDay().getTime() - startOfDay(lastSession).getTime()) / DAY) : null

  const insight = todayInsight({ p: profile, t, tot, waterMl: ml, hour, daysSinceWorkout: daysSince, weightChange: -lost })
  const score = dayScore({ t, tot, waterMl: ml, trained: todays.length > 0, hour })
  const beat = pastScores.length ? Math.round((pastScores.filter((x) => x < score).length / pastScores.length) * 100) : null

  const FOCUS_REGIONS = (profile.focus ?? []).filter((x): x is Region => (REGIONS as string[]).includes(x))
  if (!FOCUS_REGIONS.length) FOCUS_REGIONS.push('belly')
  const pct = (a: number, b: number) => `${Math.min(999, Math.round((a / b) * 100))}%`
  const nodes: HubNode[] = [
    {
      id: 'water',
      label: 'Water',
      value: `${(ml / 1000).toFixed(1)} L`,
      icon: Droplet,
      detail: `${fmtNumber(ml)} of ${fmtNumber(t.waterMl)} ml. Staying hydrated keeps hunger in check and energy up.`,
      regions: ['face'],
    },
    {
      id: 'calories',
      label: 'Calories',
      value: left >= 0 ? `${fmtNumber(left)} left` : `${fmtNumber(-left)} over`,
      icon: Flame,
      detail: `${fmtNumber(Math.round(tot.kcal))} eaten of ${fmtNumber(t.kcal)}. A steady ${fmtNumber(t.deficit)} calorie deficit is what trims your stomach and face over time.`,
      regions: ['belly'],
    },
    {
      id: 'activity',
      label: 'Activity',
      value: `${week.count} / ${settings.weeklyGoal}`,
      icon: Footprints,
      detail: todays.length ? `Workout done today, about ${burned} kcal burned.` : `${week.count} of ${settings.weeklyGoal} workouts this week. Movement protects muscle while you lose fat.`,
      regions: ['thighs'],
    },
    {
      id: 'protein',
      label: 'Protein',
      value: pct(tot.protein, t.protein),
      icon: Beef,
      detail: `${Math.round(tot.protein)} of ${t.protein} g. Protein keeps you full and holds on to muscle in a deficit.`,
      regions: ['chest', 'arms'],
    },
    {
      id: 'weight',
      label: 'Weight',
      value: `${weight} lbs`,
      icon: Scale,
      detail: lost > 0 ? `${lost} lbs down, ${toGo} to go. ${Math.round((lost / totalToLose) * 100)}% of the way to ${profile.goalWeightLbs}.` : `${toGo} lbs to your goal of ${profile.goalWeightLbs}. Weigh in each morning for the clearest trend.`,
      regions: FOCUS_REGIONS,
    },
  ]

  const headline = tot.kcal === 0 ? 'Let’s make today count.' : left < 0 ? 'A little over today.' : score >= 75 ? 'Your body is doing well today.' : 'You’re on track today.'
  const sub = [
    tot.kcal === 0 ? 'Nothing logged yet.' : left >= 0 ? 'Calories on target.' : 'Calories over target.',
    tot.protein >= t.protein * 0.6 ? 'Protein is strong.' : 'Protein needs a boost.',
    todays.length ? 'Workout done.' : todayRoutine ? 'Workout planned.' : 'Rest day.',
  ].join(' ')

  const start = async (r: Routine) => {
    await startSession(r)
    nav('/workout')
  }

  const showInstall = isIOS() && !isStandalone() && !settings.installHintDismissed

  return (
    <Page tone="dawn">
      <div className={st.top}>
        <span className={st.brand}>FITAPP</span>
        <IconButton aria-label="Settings" onClick={() => nav('/settings')} className={st.avatar}>
          {(settings.name || '?')[0].toUpperCase()}
        </IconButton>
      </div>

      <Reveal i={0}>
        <div className={st.hello}>
          {greeting()}, {settings.name || 'there'}
        </div>
        <h1 className={st.headline}>{headline}</h1>
        <p className={st.sub}>{sub}</p>
      </Reveal>

      {showInstall && (
        <Reveal i={1} className={cx(ui.card, st.install)}>
          <div style={{ minWidth: 0 }}>
            <div style={{ fontWeight: 600, marginBottom: 4 }}>Install FitApp</div>
            <div className={ui.small} style={{ color: 'var(--text-2)' }}>
              Tap <Share size={14} style={{ display: 'inline', verticalAlign: '-2px' }} /> Share, then <b>Add to Home Screen</b>. Data in Safari stays separate from the installed app.
            </div>
          </div>
          <IconButton plain aria-label="Dismiss" onClick={() => saveSettings({ installHintDismissed: true })}>
            <X size={18} />
          </IconButton>
        </Reveal>
      )}

      {active && (
        <Reveal i={1}>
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

      <div className={st.hubWrap}>
        <BodyHub nodes={nodes} sex={profile.sex} level={bodyLevel(profile.heightCm, weight)} />
      </div>

      <Reveal i={3} className={cx(ui.card, st.score)}>
        <div className={st.scoreNum}>
          <Num value={score} />
        </div>
        <div className={st.scoreDivider} />
        <div style={{ minWidth: 0 }}>
          <div className={st.scoreTitle}>Day score</div>
          <div className={st.scoreSub}>
            {beat !== null ? (
              <>
                Better than <b>{beat}%</b> of your recent days.
              </>
            ) : (
              'Calories, protein, water and training against your plan so far.'
            )}
          </div>
        </div>
      </Reveal>

      <Reveal i={4} className={cx(ui.card, st.insight)}>
        <div className={st.insightHead}>
          <motion.span className={st.sparkle} animate={{ rotate: [0, 12, -8, 0] }} transition={{ duration: 2.4, repeat: Infinity, repeatDelay: 3 }}>
            <Sparkles size={18} />
          </motion.span>
          <div style={{ minWidth: 0 }}>
            <div className={st.insightKicker}>FitApp noticed</div>
            <div className={st.insightTitle}>{insight.title}</div>
            <p className={st.insightBody}>{insight.body}</p>
          </div>
        </div>
        {insight.action && (
          <motion.div whileTap={{ scale: 0.98 }} transition={{ type: 'spring', stiffness: 500, damping: 30 }}>
            <Link to={insight.action.to} className={st.action}>
              <span className={st.actionIcon}>
                <ArrowRight size={16} />
              </span>
              <div style={{ minWidth: 0 }}>
                <div className={st.actionLabel}>
                  {insight.action.label} <ArrowRight size={15} style={{ display: 'inline', verticalAlign: '-2px' }} />
                </div>
                <div className={ui.rowSub}>{insight.action.sub}</div>
              </div>
            </Link>
          </motion.div>
        )}
      </Reveal>

      <Reveal i={5}>
        <PressCard
          className={st.next}
          onClick={() => (todays.length ? nav(`/progress/session/${todays[todays.length - 1].id}`) : todayRoutine && !active ? start(todayRoutine) : nav('/train'))}
        >
          <div style={{ minWidth: 0 }}>
            <div className={st.nextTitle}>{todays.length ? 'Workout complete' : todayRoutine ? todayRoutine.name : 'Rest day'}</div>
            <div className={ui.rowSub} style={{ whiteSpace: 'normal' }}>
              {todays.length
                ? `${todays[todays.length - 1].name} · about ${burned} kcal burned`
                : todayRoutine
                  ? `${todayRoutine.items.length} exercises · about ${estimateMinutes(todayRoutine)} minutes`
                  : 'A 30 minute walk still burns about 150 kcal'}
            </div>
          </div>
          <span className={st.whitePill}>{todays.length ? 'View' : todayRoutine ? 'Start' : 'Train'}</span>
        </PressCard>
      </Reveal>

      <Reveal i={6} className={st.quick}>
        {[
          { label: 'Food', icon: Flame, to: '/food' },
          { label: 'Water', icon: Droplet, to: '/food' },
          { label: 'Weight', icon: Scale, to: '/progress' },
        ].map((q) => (
          <motion.div key={q.label} whileTap={{ scale: 0.94 }} transition={{ type: 'spring', stiffness: 500, damping: 26 }} style={{ flex: 1 }}>
            <Link to={q.to} className={st.quickBtn}>
              <Plus size={15} />
              {q.label}
            </Link>
          </motion.div>
        ))}
      </Reveal>
    </Page>
  )
}
