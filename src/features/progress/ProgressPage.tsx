import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { ChevronRight, Flame, Plus, Scale } from 'lucide-react'
import { db } from '../../db/db'
import { Button, Chips, Empty, Header, Page, Section, ui, cx } from '../../components/ui'
import { Bars, DotCalendar } from '../../components/charts'
import { WeightTrend } from '../../components/WeightTrend'
import { useProfile } from '../../lib/profile'
import { startOfDay } from '../../lib/date'
import WeightSheet from '../../components/WeightSheet'
import { DAY, fmtDate, fmtMinutes, relativeDay, startOfWeek } from '../../lib/date'
import { fmtCompact, fmtNumber, sessionDuration, sessionVolume, sessionsByDay, weekStreak, weekSummary } from '../../lib/stats'
import { useSettings } from '../../lib/settings'
import st from './Progress.module.css'

type Metric = 'count' | 'seconds' | 'volume'
const METRICS: { id: Metric; label: string }[] = [
  { id: 'count', label: 'Workouts' },
  { id: 'seconds', label: 'Time' },
  { id: 'volume', label: 'Volume' },
]

export default function ProgressPage() {
  const settings = useSettings()
  const profile = useProfile()
  const sessions = useLiveQuery(() => db.sessions.where('status').equals('done').reverse().sortBy('startedAt'), [])
  const weights = useLiveQuery(() => db.weights.orderBy('at').toArray(), [])
  const [metric, setMetric] = useState<Metric>('count')
  const [weightOpen, setWeightOpen] = useState(false)

  const list = sessions ?? []
  const week = weekSummary(list)
  const streak = weekStreak(list, settings.weeklyGoal)
  const activeDays = useMemo(() => new Set(sessionsByDay(list).keys()), [list])

  const weeks = useMemo(() => {
    const ws = startOfWeek().getTime()
    return Array.from({ length: 8 }, (_, i) => {
      const start = new Date(ws - (7 - i) * 7 * DAY)
      const sum = weekSummary(list, start)
      const value = metric === 'count' ? sum.count : metric === 'seconds' ? Math.round(sum.seconds / 60) : sum.volume
      return { label: i === 7 ? 'This' : fmtDate(start, { month: 'numeric', day: 'numeric' }), value }
    })
  }, [list, metric])
  const thisWeekVal = weeks[weeks.length - 1].value
  const avg = Math.round(weeks.slice(0, 7).reduce((n, w) => n + w.value, 0) / 7)
  const metricFmt = (v: number) => (metric === 'count' ? `${v}` : metric === 'seconds' ? `${v} min` : `${fmtCompact(v)} lbs`)

  const latest = weights?.[weights.length - 1]
  const monthAgo = weights?.find((w) => w.at >= Date.now() - 30 * DAY)
  const change = latest && monthAgo && monthAgo.id !== latest.id ? Math.round((latest.lbs - monthAgo.lbs) * 10) / 10 : null

  // group history by month
  const groups = useMemo(() => {
    const m = new Map<string, typeof list>()
    for (const s of list) {
      const k = fmtDate(s.startedAt, { month: 'long', year: 'numeric' })
      m.set(k, [...(m.get(k) ?? []), s])
    }
    return [...m.entries()]
  }, [list])

  return (
    <Page tone="dusk">
      <Header title="Progress" />

      <div className={st.stats}>
        <div>
          <div className={cx(st.statNum, 'num')}>
            {week.count}
            <span className={ui.unit}>/ {settings.weeklyGoal}</span>
          </div>
          <div className={ui.rowSub}>This week</div>
        </div>
        <div>
          <div className={cx(st.statNum, 'num')}>{fmtMinutes(week.seconds)}</div>
          <div className={ui.rowSub}>Time</div>
        </div>
        <div>
          <div className={cx(st.statNum, 'num')}>
            {streak}
            <Flame size={18} color={streak ? 'var(--accent)' : 'var(--text-3)'} style={{ display: 'inline', marginLeft: 4, verticalAlign: '-1px' }} />
          </div>
          <div className={ui.rowSub}>Week streak</div>
        </div>
      </div>

      <div className={ui.card} style={{ marginTop: 12 }}>
        <div className={st.chartHead}>
          <div style={{ minWidth: 0 }}>
            <div className={ui.label}>Last 8 weeks</div>
            <div className={cx(st.chartNum, 'num')}>{metricFmt(thisWeekVal)}</div>
            <div className={ui.rowSub}>this week · avg {metricFmt(avg)}</div>
          </div>
        </div>
        <div style={{ margin: '4px 0 18px' }}>
          <Chips items={METRICS} value={metric} onChange={setMetric} />
        </div>
        <Bars data={weeks} color="var(--accent)" />
      </div>

      <div className={cx(ui.card, st.weight)} style={{ marginTop: 12 }}>
        <div className={st.weightHead}>
          <div style={{ minWidth: 0 }}>
            <div className={ui.label}>
              <Scale size={15} /> Body weight
            </div>
            <div className={cx(ui.big, 'num')} style={{ marginTop: 8, fontSize: 38 }}>
              {latest ? latest.lbs : '—'}
              {latest && <span className={ui.unit}>lbs</span>}
            </div>
            <div className={ui.rowSub}>
              {latest
                ? change !== null
                  ? `${change > 0 ? '+' : ''}${change} lbs in 30 days`
                  : `Logged ${relativeDay(latest.at).toLowerCase()}`
                : 'Log your weight to see the trend'}
            </div>
          </div>
          <Button small variant="secondary" onClick={() => setWeightOpen(true)}>
            <Plus size={15} /> Log
          </Button>
        </div>
        {weights && weights.length > 0 && profile && (
          <div style={{ marginTop: 18 }}>
            <WeightTrend
              weights={weights}
              workoutDays={[...new Set(list.map((s) => startOfDay(s.startedAt).getTime() + 12 * 3600 * 1000))]}
              goal={profile.goalWeightLbs}
              paceLbs={profile.paceLbs}
            />
            <div className={ui.rowSub} style={{ marginTop: 10 }}>
              Goal {profile.goalWeightLbs} lbs · dashed line is your planned pace
            </div>
          </div>
        )}
      </div>

      <Section title="Consistency">
        <div className={ui.card}>
          <DotCalendar active={activeDays} />
        </div>
      </Section>

      <Section title="History">
        {list.length === 0 ? (
          <div className={ui.card}>
            <Empty title="No workouts yet">Finished workouts show up here.</Empty>
          </div>
        ) : (
          groups.map(([month, items]) => (
            <div key={month} style={{ marginBottom: 20 }}>
              <div className={st.month}>{month}</div>
              <div className={ui.list}>
                {items.map((s) => (
                  <Link key={s.id} to={`/progress/session/${s.id}`} className={ui.row}>
                    <div className={st.dateBox}>
                      <span>{fmtDate(s.startedAt, { weekday: 'short' })}</span>
                      <b className="num">{new Date(s.startedAt).getDate()}</b>
                    </div>
                    <div className={ui.rowMain}>
                      <div className={ui.rowTitle}>{s.name}</div>
                      <div className={ui.rowSub}>
                        {fmtMinutes(sessionDuration(s))} · {fmtNumber(sessionVolume(s))} lbs · {s.exercises.length} exercise{s.exercises.length === 1 ? "" : "s"}
                      </div>
                    </div>
                    <div className={ui.rowEnd}>
                      <ChevronRight size={18} />
                    </div>
                  </Link>
                ))}
              </div>
            </div>
          ))
        )}
      </Section>

      <WeightSheet open={weightOpen} onClose={() => setWeightOpen(false)} last={latest?.lbs} />
    </Page>
  )
}
