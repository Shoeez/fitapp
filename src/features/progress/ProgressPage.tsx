import { useMemo, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { motion } from 'motion/react'
import { ArrowDown, ArrowUp, Beef, ChevronRight, Droplet, Dumbbell, Flame, MoreHorizontal, Scale } from 'lucide-react'
import { db } from '../../db/db'
import { BarHeader, Chips, IconButton, Page, PressCard, Section, ui, cx } from '../../components/ui'
import { Bars } from '../../components/charts'
import { WeightTrend } from '../../components/WeightTrend'
import { TickGauge } from '../../components/gauges'
import { REGIONS, bodyLevel, type Region } from '../../components/Body'
import ParticleBody from '../../components/ParticleBody'
import { Num, Reveal } from '../../components/motion'
import { useProfile, totals } from '../../lib/profile'
import { trendAt, weightTrend } from '../../lib/trend'
import WeightSheet from '../../components/WeightSheet'
import { DAY, dayKey, fmtDate, fmtMinutes, startOfDay, startOfWeek } from '../../lib/date'
import { fmtCompact, fmtNumber, sessionDuration, sessionVolume, weekSummary } from '../../lib/stats'
import { useSettings } from '../../lib/settings'
import { BurnCard, MeasureCard, PhotoCard } from './BodyCards'
import st from './Progress.module.css'
import { CheckIns, Insights, Milestones, MonthRecap, MuscleWeek } from './ReportCards'
import DayCalendar from './DayCalendar'
import Trophies from './Trophies'
import { haptic } from '../../lib/reward'

type View = 'overview' | 'calendar' | 'body' | 'training'
const VIEWS: { id: View; label: string }[] = [
  { id: 'overview', label: 'Overview' },
  { id: 'calendar', label: 'Calendar' },
  { id: 'body', label: 'Body' },
  { id: 'training', label: 'Training' },
]

type Metric = 'count' | 'seconds' | 'volume'
const METRICS: { id: Metric; label: string }[] = [
  { id: 'count', label: 'Workouts' },
  { id: 'seconds', label: 'Time' },
  { id: 'volume', label: 'Volume' },
]

const round1 = (n: number) => Math.round(n * 10) / 10

// averages over logged days in [from, to)
function useDriving() {
  return useLiveQuery(async () => {
    const today = startOfDay().getTime()
    const keys = (from: number, n: number) => Array.from({ length: n }, (_, i) => dayKey(from + i * DAY))
    const cur = keys(today - 7 * DAY, 7)
    const prev = keys(today - 14 * DAY, 7)
    const food = await db.food.where('date').anyOf([...cur, ...prev]).toArray()
    const water = await db.water.where('date').anyOf([...cur, ...prev]).toArray()
    const avg = (days: string[]) => {
      const logged = days.filter((d) => food.some((f) => f.date === d))
      const t = totals(food.filter((f) => days.includes(f.date)))
      const w = water.filter((x) => days.includes(x.date) && x.ml > 0)
      return {
        kcal: logged.length ? t.kcal / logged.length : null,
        protein: logged.length ? t.protein / logged.length : null,
        water: w.length ? w.reduce((n, x) => n + x.ml, 0) / w.length / 1000 : null,
      }
    }
    return { cur: avg(cur), prev: avg(prev) }
  }, [])
}

function Delta({ value, unit, goodWhenDown, digits = 0 }: { value: number | null; unit: string; goodWhenDown?: boolean; digits?: number }) {
  if (value === null || Math.abs(value) < (digits ? 0.05 : 0.5)) return <span className={st.deltaFlat}>steady</span>
  const good = goodWhenDown ? value < 0 : value > 0
  const Icon = value < 0 ? ArrowDown : ArrowUp
  return (
    <span className={st.delta} data-bad={!good || undefined}>
      <Icon size={12} strokeWidth={2.4} />
      {Math.abs(value).toFixed(digits)} {unit}
    </span>
  )
}

export default function ProgressPage() {
  const nav = useNavigate()
  const settings = useSettings()
  const profile = useProfile()
  const sessions = useLiveQuery(() => db.sessions.where('status').equals('done').reverse().sortBy('startedAt'), [])
  const weights = useLiveQuery(() => db.weights.orderBy('at').toArray(), [])
  const driving = useDriving()
  const [metric, setMetric] = useState<Metric>('count')
  const [weightOpen, setWeightOpen] = useState(false)
  const [shown, setShown] = useState(10)
  const [params] = useSearchParams()
  const [view, setView] = useState<View>(() => (params.get('tab') as View) || (sessionStorage.getItem('reportTab') as View) || 'overview')
  const pick = (v: View) => {
    setView(v)
    sessionStorage.setItem('reportTab', v)
  }

  const list = sessions ?? []
  const week = weekSummary(list)
  const lastWeek = weekSummary(list, new Date(startOfWeek().getTime() - 7 * DAY))

  const weeks = useMemo(() => {
    const ws = startOfWeek().getTime()
    return Array.from({ length: 8 }, (_, i) => {
      const start = new Date(ws - (7 - i) * 7 * DAY)
      const sum = weekSummary(list, start)
      const value = metric === 'count' ? sum.count : metric === 'seconds' ? Math.round(sum.seconds / 60) : sum.volume
      return { label: i === 7 ? 'Now' : i % 2 === 1 ? fmtDate(start, { month: 'short', day: 'numeric' }) : '', value }
    })
  }, [list, metric])
  const thisWeekVal = weeks[weeks.length - 1].value
  const avg = Math.round(weeks.slice(0, 7).reduce((n, w) => n + w.value, 0) / 7)
  const metricFmt = (v: number) => (metric === 'count' ? `${v}` : metric === 'seconds' ? `${v} min` : `${fmtCompact(v)} lbs`)

  const latest = weights?.[weights.length - 1]
  const start = profile?.startWeightLbs ?? weights?.[0]?.lbs ?? 0
  const goal = profile?.goalWeightLbs ?? start
  const trend = useMemo(() => weightTrend(weights ?? []), [weights])
  const current = trend.length ? round1(trend[trend.length - 1].trend) : start
  const lost = round1(start - current)
  // dial runs from goal (left) to a little above start (right)
  const lo = Math.min(goal, current) - 2
  const hi = Math.max(start, current) + 4
  const pos = (v: number) => (hi > lo ? (v - lo) / (hi - lo) : 0)
  const pct = start > goal ? Math.max(0, Math.min(100, Math.round(((start - current) / (start - goal)) * 100))) : 0
  const loggedToday = latest && latest.date === dayKey()
  const weekAgo = weights?.filter((w) => w.at <= Date.now() - 6 * DAY).pop()
  const trendWeekAgo = trendAt(trend, Date.now() - 7 * DAY)
  const weekChange = trend.length && weekAgo && trendWeekAgo !== null ? round1(current - trendWeekAgo) : null
  const sinceLabel = profile ? fmtDate(profile.createdAt, { month: 'short', day: 'numeric' }) : ''

  const groups = useMemo(() => {
    const m = new Map<string, typeof list>()
    for (const s of list.slice(0, shown)) {
      const k = fmtDate(s.startedAt, { month: 'long', year: 'numeric' })
      m.set(k, [...(m.get(k) ?? []), s])
    }
    return [...m.entries()]
  }, [list, shown])

  const c = driving?.cur
  const p = driving?.prev
  const diff = (a?: number | null, b?: number | null) => (a != null && b != null ? a - b : null)
  const rows = [
    { icon: Flame, label: 'Calories a day', sub: 'Daily average', value: c?.kcal, unit: 'kcal', delta: diff(c?.kcal, p?.kcal), down: true, du: 'kcal', fmt: (n: number) => fmtNumber(Math.round(n)) },
    { icon: Beef, label: 'Protein a day', sub: 'Daily average', value: c?.protein, unit: 'g', delta: diff(c?.protein, p?.protein), down: false, du: 'g', fmt: (n: number) => `${Math.round(n)}` },
    { icon: Dumbbell, label: 'Workouts this week', sub: `Goal ${settings.weeklyGoal} this week`, value: week.count, unit: `of ${settings.weeklyGoal}`, delta: week.count - lastWeek.count, down: false, du: 'vs last', fmt: (n: number) => `${Math.round(n)}` },
    { icon: Droplet, label: 'Water a day', sub: 'Daily average', value: c?.water, unit: 'L', delta: diff(c?.water, p?.water), down: false, du: 'L', fmt: (n: number) => n.toFixed(1), digits: 1 },
  ]

  return (
    <Page tone="dusk">
      <BarHeader
        title="Report"
        right={
          <IconButton aria-label="Settings" onClick={() => nav('/settings')}>
            <MoreHorizontal size={20} />
          </IconButton>
        }
      />

      <Reveal i={0} className={st.dial}>
        <TickGauge
          value={pos(current)}
          color="var(--teal)"
          size={340}
        >
          <motion.div className={st.mesh} initial={{ opacity: 0, y: 24, scale: 0.94 }} animate={{ opacity: 1, y: 0, scale: 1 }} transition={{ type: 'spring', stiffness: 110, damping: 18, delay: 0.15 }}>
            <ParticleBody sex={profile?.sex} level={profile ? bodyLevel(profile.heightCm, current) : 1} regions={profile?.focus?.filter((f): f is Region => (REGIONS as string[]).includes(f))} />
          </motion.div>
        </TickGauge>
        <div className={st.bigWeight}>
          <Num value={current} format={(n) => n.toFixed(1)} />
          <span>lbs</span>
        </div>
        <div className={st.since}>
          {lost > 0 ? `${lost} lb down since ${sinceLabel}` : lost < 0 ? `${Math.abs(lost)} lb up since ${sinceLabel}` : `Since ${sinceLabel}`}
        </div>
        <div className={st.track} role="img" aria-label={`${pct}% of the way from ${round1(start)} to ${goal} lb`}>
          <div className={st.trackBar}>
            <motion.i initial={{ width: 0 }} animate={{ width: `${Math.max(pct, 2)}%` }} transition={{ type: 'spring', stiffness: 60, damping: 18, delay: 0.4 }} />
          </div>
          <div className={st.trackEnds}>
            <span className="num">{round1(start)}</span>
            <span className="num">Goal {goal}</span>
          </div>
        </div>
        <motion.button type="button" className={st.logPill} data-done={loggedToday || undefined} whileTap={{ scale: 0.92 }} onClick={() => setWeightOpen(true)}>
          <Scale size={15} /> {loggedToday ? 'Weighed in today' : 'Log weight'}
        </motion.button>
      </Reveal>

      <div className={st.tabs} role="tablist" aria-label="Report sections">
        {VIEWS.map((v) => (
          <button
            key={v.id}
            type="button"
            role="tab"
            aria-selected={view === v.id}
            onClick={() => {
              haptic()
              pick(v.id)
            }}
          >
            {view === v.id && <motion.span layoutId="report-tab" className={st.tabOn} transition={{ type: 'spring', bounce: 0.15, duration: 0.35 }} />}
            <span>{v.label}</span>
          </button>
        ))}
      </div>

      <motion.div key={view} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ type: 'spring', stiffness: 380, damping: 34 }}>
        {view === 'overview' && (
          <>
            <div className={st.tiles}>
              {rows.map((r) => (
                <div key={r.label} className={st.tile}>
                  <span className={st.tileLabel}>{r.label}</span>
                  <div className={cx(st.tileVal, 'num')}>
                    {r.value != null ? r.fmt(r.value) : '—'}
                    <small>{r.unit}</small>
                  </div>
                  <Delta value={r.delta} unit={r.du} goodWhenDown={r.down} digits={r.digits} />
                </div>
              ))}
            </div>
            <Insights sessions={list} />
            {weights && weights.length > 0 && profile && (
              <div className={cx(ui.card, st.trend)}>
                <div className={st.kicker}>Trend weight</div>
                <div className={st.trendNum}>
                  {weekChange === null ? '—' : <Num value={weekChange} format={(n) => `${n > 0 ? '+' : n < 0 ? '−' : ''}${Math.abs(n).toFixed(1)}`} />}
                  <span>lbs this week</span>
                </div>
                <p className={st.trendSentence}>
                  {weekChange === null
                    ? 'Log a few more mornings to see your weekly change.'
                    : weekChange <= -profile.paceLbs * 0.6
                      ? `Right on your ${profile.paceLbs} lb a week pace. The dashed line shows where it leads.`
                      : weekChange < 0
                        ? 'Moving down, a little slower than planned. Water and sleep can mask progress for days.'
                        : 'Up this week. One week is noise, the trend over a month is what counts.'}
                </p>
                <WeightTrend
                  weights={weights}
                  workoutDays={[...new Set(list.map((s) => startOfDay(s.startedAt).getTime() + 12 * 3600 * 1000))]}
                  goal={profile.goalWeightLbs}
                  paceLbs={profile.paceLbs}
                />
                <div className={st.legend}>
                  <span>
                    <i className={st.lgLine} /> Trend
                  </span>
                  <span>
                    <i className={st.lgDash} /> Plan
                  </span>
                  <span>
                    <i className={st.lgBar} /> Workout
                  </span>
                </div>
              </div>
            )}
            {profile && trend.length > 0 && <Milestones profile={profile} trend={trend} current={current} />}
            <CheckIns />
            <Trophies lost={lost} />
            <MonthRecap sessions={list} trend={trend} />
          </>
        )}

        {view === 'calendar' && <DayCalendar />}

        {view === 'body' && profile && (
          <>
            <BurnCard profile={profile} trend={trend} current={current} />
            <MeasureCard profile={profile} />
            <PhotoCard current={current} />
          </>
        )}

        {view === 'training' &&
          (list.length === 0 ? (
            <div className={cx(ui.card, st.trainEmpty)}>
              <Dumbbell size={26} />
              <b>No workouts yet</b>
              <p>Your weekly chart and history fill in after your first workout.</p>
              <motion.button type="button" className={st.whitePill} whileTap={{ scale: 0.94 }} onClick={() => nav('/train')}>
                Start one
              </motion.button>
            </div>
          ) : (
            <>
              <div className={ui.card}>
                <div className={st.kicker}>Last 8 weeks</div>
                <div className={cx(st.chartNum, 'num')}>{metricFmt(thisWeekVal)}</div>
                <div className={ui.rowSub}>this week · avg {metricFmt(avg)}</div>
                <div style={{ margin: '14px 0 18px' }}>
                  <Chips items={METRICS} value={metric} onChange={setMetric} />
                </div>
                <Bars data={weeks} color="var(--teal)" />
              </div>
              <MuscleWeek sessions={list} />
              <Section title="History">
                {groups.map(([month, items]) => (
                  <div key={month} style={{ marginBottom: 20 }}>
                    <div className={st.month}>{month}</div>
                    <div className={ui.list}>
                      {items.map((s) => (
                        <PressCard key={s.id} className={ui.row} onClick={() => nav(`/progress/session/${s.id}`)}>
                          <div className={st.dateBox}>
                            <span>{fmtDate(s.startedAt, { weekday: 'short' })}</span>
                            <b className="num">{new Date(s.startedAt).getDate()}</b>
                          </div>
                          <div className={ui.rowMain}>
                            <div className={ui.rowTitle}>{s.name}</div>
                            <div className={ui.rowSub}>
                              {fmtMinutes(sessionDuration(s))} · {fmtNumber(sessionVolume(s))} lbs · {s.exercises.length} exercise{s.exercises.length === 1 ? '' : 's'}
                            </div>
                          </div>
                          <div className={ui.rowEnd}>
                            <ChevronRight size={18} />
                          </div>
                        </PressCard>
                      ))}
                    </div>
                  </div>
                ))}
                {list.length > shown && (
                  <button type="button" className={st.more} onClick={() => setShown(shown + 20)}>
                    Show older workouts
                  </button>
                )}
              </Section>
            </>
          ))}
      </motion.div>

      <WeightSheet open={weightOpen} onClose={() => setWeightOpen(false)} last={latest?.lbs} />
    </Page>
  )
}
