import { useMemo } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { ArrowRight, Beef, ChevronRight, Droplet, Dumbbell, Flame, Scale, Share, Sparkles, Target, TrendingDown, TrendingUp, X } from 'lucide-react'
import { db } from '../../db/db'
import { getActiveSession, startSession } from '../../db/sessions'
import type { Routine } from '../../db/types'
import { Button, IconButton, Page, Section, ui, cx } from '../../components/ui'
import { DotCalendar } from '../../components/charts'
import { TickGauge } from '../../components/gauges'
import { DAY, addDays, dayKey, fmtDate, startOfDay, startOfWeek } from '../../lib/date'
import { sessionDuration, sessionsByDay, weekStreak, weekSummary, fmtNumber } from '../../lib/stats'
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

function Delta({ value, unit, goodWhenDown = true }: { value: number; unit?: string; goodWhenDown?: boolean }) {
  if (!value) return null
  const down = value < 0
  const good = down === goodWhenDown
  return (
    <span className={st.delta} style={{ color: good ? 'var(--good)' : 'var(--pink)' }}>
      {down ? '▼' : '▲'} {Math.abs(value)}
      {unit}
    </span>
  )
}

export default function TodayPage() {
  const nav = useNavigate()
  const settings = useSettings()
  const { profile, weight, t } = useTargets()
  const routines = useLiveQuery(() => db.routines.orderBy('order').toArray(), [])
  const sessions = useLiveQuery(() => db.sessions.where('status').equals('done').toArray(), [])
  const active = useLiveQuery(() => getActiveSession(), [])
  const water = useLiveQuery(() => db.water.get(dayKey()), [])
  const food = useDayFood()
  const weekFood = useLiveQuery(() => db.food.where('date').aboveOrEqual(dayKey(startOfWeek())).toArray(), [])
  const weights = useLiveQuery(() => db.weights.orderBy('at').toArray(), [])

  const now = new Date()
  const hour = now.getHours()
  const byDay = useMemo(() => sessionsByDay(sessions ?? []), [sessions])
  const activeDays = useMemo(() => new Set(byDay.keys()), [byDay])
  const todays = byDay.get(dayKey()) ?? []
  const tot = totals(food ?? [])
  const ml = water?.ml ?? 0
  const week = weekSummary(sessions ?? [])
  const streak = weekStreak(sessions ?? [], settings.weeklyGoal)

  if (!profile || !t || !weight) return null

  const burned = workoutKcal(todays.reduce((n, s) => n + sessionDuration(s), 0) / 60, weight)
  const left = Math.round(t.kcal - tot.kcal)
  const over = left < 0
  const lost = Math.round((profile.startWeightLbs - weight) * 10) / 10
  const toGo = Math.max(0, Math.round((weight - profile.goalWeightLbs) * 10) / 10)

  const dow = now.getDay()
  const todayRoutine = routines?.find((r) => r.days.includes(dow))
  const lastSession = (sessions ?? []).reduce((m, s) => Math.max(m, s.startedAt), 0)
  const daysSince = lastSession ? Math.floor((startOfDay().getTime() - startOfDay(lastSession).getTime()) / DAY) : null

  const insight = todayInsight({ p: profile, t, tot, waterMl: ml, hour, daysSinceWorkout: daysSince, weightChange: -lost })
  const score = dayScore({ t, tot, waterMl: ml, trained: todays.length > 0, hour })

  const weekKcal = new Map<string, number>()
  for (const f of weekFood ?? []) weekKcal.set(f.date, (weekKcal.get(f.date) ?? 0) + f.kcal * f.servings)
  // only finished days, today is still in progress
  const loggedDays = [...weekKcal.entries()].filter(([k]) => k !== dayKey()).map(([, v]) => v)
  const avgKcal = loggedDays.length ? Math.round(loggedDays.reduce((a, b) => a + b, 0) / loggedDays.length) : 0

  const weekAgo = weights?.filter((w) => w.at <= Date.now() - 6 * DAY).pop()
  const weekChange = weekAgo ? Math.round((weight - weekAgo.lbs) * 10) / 10 : 0

  const start = async (r: Routine) => {
    await startSession(r)
    nav('/workout')
  }

  const headline =
    tot.kcal === 0 ? 'Let’s make today count.' : over ? 'A little over today.' : score >= 75 ? 'You’re doing well today.' : 'You’re on track today.'

  const showInstall = isIOS() && !isStandalone() && !settings.installHintDismissed
  const weekDays = Array.from({ length: 7 }, (_, i) => addDays(startOfWeek(), i))

  return (
    <Page tone="dawn">
      <header className={st.head}>
        <div style={{ minWidth: 0 }}>
          <div className={st.hello}>
            {greeting()}, {settings.name || 'there'}
          </div>
          <h1 className={st.headline}>{headline}</h1>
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
          const kc = weekKcal.get(k) ?? 0
          const trained = activeDays.has(k)
          const isToday = k === dayKey()
          const future = d.getTime() > now.getTime() && !isToday
          const state = future ? 'future' : kc === 0 ? 'empty' : kc > t.kcal + 100 ? 'over' : 'ok'
          return (
            <div key={k} className={st.day}>
              <span className={cx(st.dayName, isToday && st.dayNameOn)}>{fmtDate(d, { weekday: 'short' })}</span>
              <span className={st.dayCircle} data-state={state} data-today={isToday || undefined}>
                <span className="num">{d.getDate()}</span>
              </span>
              <span className={st.trainDot} style={{ opacity: trained ? 1 : 0 }} />
            </div>
          )
        })}
      </div>

      <div className={st.gaugeWrap}>
        <TickGauge
          value={tot.kcal / t.kcal}
          over={over}
          left={
            <div className={st.gaugeSide}>
              <span className="num">{fmtNumber(Math.round(tot.kcal))}</span>
              <small>Eaten</small>
            </div>
          }
          right={
            <div className={st.gaugeSide}>
              <span className="num">{fmtNumber(burned)}</span>
              <small>Burned</small>
            </div>
          }
        >
          <div className={st.gaugeLabel}>{over ? 'Calories over' : 'Calories left'}</div>
          <div className={cx(st.gaugeNum, 'num')} style={{ color: over ? 'var(--pink)' : undefined }}>
            {fmtNumber(Math.abs(left))}
          </div>
          <div className={st.gaugeSub}>of {fmtNumber(t.kcal)} kcal</div>
        </TickGauge>
        <div className={st.pill}>
          {lost > 0 ? (
            <>
              <b className="num">{lost} lbs</b> down since you started
            </>
          ) : (
            <>
              <b className="num">{toGo} lbs</b> to your goal of {profile.goalWeightLbs}
            </>
          )}
        </div>
      </div>

      {/* workout card, like the re-test card */}
      <div className={cx(ui.card, st.next)}>
        {todays.length > 0 ? (
          <>
            <div style={{ minWidth: 0 }}>
              <div className={st.nextTitle}>Workout done</div>
              <div className={ui.rowSub}>
                {todays[todays.length - 1].name} · about {fmtNumber(burned)} kcal burned
              </div>
            </div>
            <button type="button" className={st.whitePill} onClick={() => nav(`/progress/session/${todays[todays.length - 1].id}`)}>
              View
            </button>
          </>
        ) : todayRoutine ? (
          <>
            <div style={{ minWidth: 0 }}>
              <div className={st.nextTitle}>{todayRoutine.name}</div>
              <div className={ui.rowSub}>
                Today · {todayRoutine.items.length} exercises · {estimateMinutes(todayRoutine)} min
              </div>
            </div>
            <button type="button" className={st.whitePill} onClick={() => start(todayRoutine)} disabled={!!active}>
              Start
            </button>
          </>
        ) : (
          <>
            <div style={{ minWidth: 0 }}>
              <div className={st.nextTitle}>Rest day</div>
              <div className={ui.rowSub}>A 30 minute walk still burns about 150 kcal</div>
            </div>
            <button type="button" className={st.whitePill} onClick={() => nav('/train')}>
              Train
            </button>
          </>
        )}
      </div>

      <Section title="What’s driving it" link={<Link to="/food">Log food</Link>}>
        <div className={ui.list}>
          <Link to="/food" className={ui.row}>
            <span className={ui.iconCircle}>
              <Beef size={19} color="var(--protein)" />
            </span>
            <div className={ui.rowMain}>
              <div className={ui.rowTitle}>Protein</div>
              <div className={ui.rowSub}>Goal {t.protein} g</div>
            </div>
            <div className={st.metric}>
              <span className="num">{Math.round(tot.protein)}</span>
              <small>g</small>
            </div>
          </Link>
          <Link to="/food" className={ui.row}>
            <span className={ui.iconCircle}>
              <Droplet size={19} color="var(--water)" />
            </span>
            <div className={ui.rowMain}>
              <div className={ui.rowTitle}>Water</div>
              <div className={ui.rowSub}>Goal {(t.waterMl / 1000).toFixed(1)} L</div>
            </div>
            <div className={st.metric}>
              <span className="num">{(ml / 1000).toFixed(1)}</span>
              <small>L</small>
            </div>
          </Link>
          <Link to="/train" className={ui.row}>
            <span className={ui.iconCircle}>
              <Dumbbell size={18} color="var(--accent)" />
            </span>
            <div className={ui.rowMain}>
              <div className={ui.rowTitle}>Workouts</div>
              <div className={ui.rowSub}>This week</div>
            </div>
            <div className={st.metric}>
              <span className="num">{week.count}</span>
              <small>/ {settings.weeklyGoal}</small>
            </div>
          </Link>
          <Link to="/progress" className={ui.row}>
            <span className={ui.iconCircle}>
              <Scale size={18} color="var(--gold)" />
            </span>
            <div className={ui.rowMain}>
              <div className={ui.rowTitle}>Body weight</div>
              <div className={ui.rowSub}>7 day change</div>
            </div>
            <div className={st.metric}>
              <span className="num">{weight}</span>
              <small>lbs</small>
              <Delta value={weekChange} />
            </div>
          </Link>
        </div>
      </Section>

      <div className={cx(ui.card, st.score)}>
        <div className={cx(st.scoreNum, 'num')}>{score}</div>
        <div className={st.scoreDivider} />
        <div style={{ minWidth: 0 }}>
          <div className={st.scoreTitle}>Day score</div>
          <div className={ui.rowSub} style={{ whiteSpace: 'normal' }}>
            Calories, protein, water and training against your plan so far today.
          </div>
        </div>
      </div>

      <div className={cx(ui.card, st.insight)}>
        <div className={st.insightHead}>
          <span className={st.sparkle}>
            <Sparkles size={18} />
          </span>
          <div style={{ minWidth: 0 }}>
            <div className={st.insightKicker}>FitApp noticed</div>
            <div className={st.insightTitle}>{insight.title}</div>
            <p className={st.insightBody}>{insight.body}</p>
          </div>
        </div>
        {insight.action && (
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
        )}
      </div>

      <Section title="This week">
        <div className={ui.grid2}>
          <div className={cx(ui.card, st.tile)}>
            <div className={ui.label}>
              <Flame size={15} /> Avg calories
            </div>
            <div className={cx(st.tileNum, 'num')}>{avgKcal ? fmtNumber(avgKcal) : '—'}</div>
            <div className={st.tileFoot}>
              {avgKcal ? (
                <>
                  <Delta value={avgKcal - t.kcal} goodWhenDown /> <span className={ui.faint}>vs target</span>
                </>
              ) : (
                <span className={ui.faint}>Shows after a full day logged</span>
              )}
            </div>
          </div>
          <div className={cx(ui.card, st.tile)}>
            <div className={ui.label}>
              <Target size={15} /> Week streak
            </div>
            <div className={cx(st.tileNum, 'num')}>{streak}</div>
            <div className={st.tileFoot}>
              <span className={ui.faint}>weeks hitting {settings.weeklyGoal} workouts</span>
            </div>
          </div>
          <div className={cx(ui.card, st.tile)}>
            <div className={ui.label}>
              {lost >= 0 ? <TrendingDown size={15} /> : <TrendingUp size={15} />} Total change
            </div>
            <div className={cx(st.tileNum, 'num')}>
              {lost > 0 ? '−' : lost < 0 ? '+' : ''}
              {Math.abs(lost)}
              <span className={ui.unit}>lbs</span>
            </div>
            <div className={st.tileFoot}>
              <span className={ui.faint}>since {fmtDate(profile.createdAt, { month: 'short', day: 'numeric' })}</span>
            </div>
          </div>
          <div className={cx(ui.card, st.tile)}>
            <div className={ui.label}>
              <Dumbbell size={15} /> Time trained
            </div>
            <div className={cx(st.tileNum, 'num')}>
              {Math.round(week.seconds / 60)}
              <span className={ui.unit}>min</span>
            </div>
            <div className={st.tileFoot}>
              <span className={ui.faint}>{week.count} sessions</span>
            </div>
          </div>
        </div>
      </Section>

      <Section title="Consistency" link={<Link to="/progress">Progress</Link>}>
        <div className={ui.card}>
          <DotCalendar active={activeDays} />
        </div>
      </Section>

      {!food?.length && hour < 10 && (
        <Button variant="secondary" block onClick={() => nav('/food')} style={{ marginTop: 20 }}>
          Log breakfast
        </Button>
      )}
    </Page>
  )
}
