import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { AnimatePresence, motion } from 'motion/react'
import { ChevronLeft, ChevronRight, Droplet, Dumbbell, Footprints, Moon, Pencil, Scale, Smile, Zap } from 'lucide-react'
import { db } from '../../db/db'
import { useTargets, totals } from '../../lib/profile'
import { useJournal } from '../../lib/journal'
import { DAY, dayKey, fmtDate, fmtMinutes } from '../../lib/date'
import { fmtNumber, sessionDuration } from '../../lib/stats'
import { haptic } from '../../lib/reward'
import { cx, ui } from '../../components/ui'
import st from './Calendar.module.css'

const LEVELS = ['Low', 'Meh', 'Okay', 'Good', 'Great']
const MEALS = ['breakfast', 'lunch', 'dinner', 'snack'] as const
const WEEK = ['M', 'T', 'W', 'T', 'F', 'S', 'S']

type Lvl = 'on' | 'over' | 'light' | 'none' | 'future'

// one month at a time, tap a day to see everything logged on it
export default function DayCalendar() {
  const nav = useNavigate()
  const { t } = useTargets()
  const book = useJournal()
  const today = dayKey()
  const [month, setMonth] = useState(() => {
    const d = new Date()
    return new Date(d.getFullYear(), d.getMonth(), 1)
  })
  const [sel, setSel] = useState(today)
  const [dir, setDir] = useState(1)

  const first = month.getTime()
  const next = new Date(month.getFullYear(), month.getMonth() + 1, 1)
  const days = Math.round((next.getTime() - first) / DAY)
  const lead = (month.getDay() + 6) % 7

  const data = useLiveQuery(async () => {
    const from = dayKey(first), to = dayKey(next.getTime() - DAY)
    const [food, sessions, weights] = await Promise.all([
      db.food.where('date').between(from, to, true, true).toArray(),
      db.sessions.where('status').equals('done').toArray(),
      db.weights.where('date').between(from, to, true, true).toArray(),
    ])
    const kcal = new Map<string, number>()
    for (const f of food) kcal.set(f.date, (kcal.get(f.date) ?? 0) + f.kcal * f.servings)
    const lifted = new Set(sessions.map((s) => dayKey(s.startedAt)))
    return { kcal, lifted, weighed: new Set(weights.map((w) => w.date)) }
  }, [first])

  const lvl = (k: string): Lvl => {
    if (k > today) return 'future'
    const v = data?.kcal.get(k)
    if (v === undefined || !t) return 'none'
    return v > t.kcal * 1.1 ? 'over' : v < t.kcal * 0.5 ? 'light' : 'on'
  }

  const cells = useMemo(() => Array.from({ length: days }, (_, i) => new Date(month.getFullYear(), month.getMonth(), i + 1)), [month, days])
  const counts = cells.reduce(
    (a, d) => {
      const l = lvl(dayKey(d))
      if (l === 'on') a.on++
      if (l !== 'none' && l !== 'future') a.logged++
      if (data?.lifted.has(dayKey(d))) a.lifts++
      return a
    },
    { on: 0, logged: 0, lifts: 0 },
  )
  const thisMonth = month.getFullYear() === new Date().getFullYear() && month.getMonth() === new Date().getMonth()

  const go = (n: number) => {
    haptic()
    setDir(n)
    setMonth(new Date(month.getFullYear(), month.getMonth() + n, 1))
  }

  return (
    <>
      <div className={cx(ui.card, st.cal)}>
        <div className={st.head}>
          <button type="button" className={st.nav} onClick={() => go(-1)} aria-label="Previous month">
            <ChevronLeft size={20} />
          </button>
          <div className={st.title}>
            <b>{fmtDate(month, { month: 'long' })}</b>
            <span>{month.getFullYear()}</span>
          </div>
          <button type="button" className={st.nav} onClick={() => go(1)} aria-label="Next month" disabled={thisMonth}>
            <ChevronRight size={20} />
          </button>
        </div>
        <div className={st.week}>
          {WEEK.map((w, i) => (
            <span key={i}>{w}</span>
          ))}
        </div>
        <AnimatePresence mode="popLayout" initial={false} custom={dir}>
          <motion.div
            key={first}
            className={st.grid}
            initial={{ x: dir * 50, opacity: 0 }}
            animate={{ x: 0, opacity: 1 }}
            exit={{ x: dir * -50, opacity: 0 }}
            transition={{ type: 'spring', stiffness: 420, damping: 38 }}
          >
            {Array.from({ length: lead }, (_, i) => (
              <span key={'b' + i} />
            ))}
            {cells.map((d) => {
              const k = dayKey(d)
              const l = lvl(k)
              return (
                <button
                  key={k}
                  type="button"
                  className={st.day}
                  data-l={l}
                  data-sel={k === sel || undefined}
                  data-today={k === today || undefined}
                  disabled={l === 'future'}
                  aria-label={fmtDate(d, { weekday: 'long', month: 'long', day: 'numeric' })}
                  aria-pressed={k === sel}
                  onClick={() => {
                    haptic()
                    setSel(k)
                  }}
                >
                  <span className="num">{d.getDate()}</span>
                  {data?.lifted.has(k) && <i className={st.lift} />}
                </button>
              )
            })}
          </motion.div>
        </AnimatePresence>
        <div className={st.sum}>
          <span>
            <i data-l="on" /> {counts.on} on target
          </span>
          <span>
            <i data-l="over" /> over
          </span>
          <span>
            <i className={st.liftKey} /> {counts.lifts} workout{counts.lifts === 1 ? '' : 's'}
          </span>
        </div>
      </div>

      <DayDetail date={sel} kcalTarget={t?.kcal} proteinTarget={t?.protein} day={book?.[sel]} onEdit={() => nav(`/food?date=${sel}`)} onSession={(id) => nav(`/progress/session/${id}`)} />
    </>
  )
}

function DayDetail({
  date,
  kcalTarget,
  proteinTarget,
  day,
  onEdit,
  onSession,
}: {
  date: string
  kcalTarget?: number
  proteinTarget?: number
  day?: { sleep?: number; energy?: number; mood?: number; steps?: number }
  onEdit: () => void
  onSession: (id: string) => void
}) {
  const d = useLiveQuery(async () => {
    const [food, water, weight, sessions] = await Promise.all([
      db.food.where('date').equals(date).toArray(),
      db.water.get(date),
      db.weights.where('date').equals(date).last(),
      db.sessions.where('status').equals('done').toArray(),
    ])
    return { food: food.sort((a, b) => a.at - b.at), water: water?.ml ?? 0, weight: weight?.lbs, sessions: sessions.filter((s) => dayKey(s.startedAt) === date) }
  }, [date])
  if (!d) return null
  const tot = totals(d.food)
  const when = new Date(date + 'T12:00')
  const empty = !d.food.length && !d.sessions.length && !d.weight && !d.water && !day
  const kPct = kcalTarget ? Math.min(1, tot.kcal / kcalTarget) : 0
  const pPct = proteinTarget ? Math.min(1, tot.protein / proteinTarget) : 0
  return (
    <motion.div key={date} className={cx(ui.card, st.detail)} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ type: 'spring', stiffness: 400, damping: 34 }}>
      <div className={st.dHead}>
        <div>
          <b>{date === dayKey() ? 'Today' : fmtDate(when, { weekday: 'long' })}</b>
          <span>{fmtDate(when, { month: 'long', day: 'numeric' })}</span>
        </div>
        <button type="button" className={st.edit} onClick={onEdit}>
          <Pencil size={14} /> Food log
        </button>
      </div>

      {empty ? (
        <p className={st.nothing}>Nothing logged this day.</p>
      ) : (
        <>
          <div className={st.bars}>
            <div>
              <div className={st.barTop}>
                <span>Calories</span>
                <b className="num">
                  {fmtNumber(Math.round(tot.kcal))}
                  {kcalTarget ? <small> / {fmtNumber(kcalTarget)}</small> : null}
                </b>
              </div>
              <div className={st.bar} data-over={(kcalTarget && tot.kcal > kcalTarget * 1.1) || undefined}>
                <motion.i initial={{ width: 0 }} animate={{ width: `${kPct * 100}%` }} transition={{ type: 'spring', stiffness: 120, damping: 20 }} />
              </div>
            </div>
            <div>
              <div className={st.barTop}>
                <span>Protein</span>
                <b className="num">
                  {Math.round(tot.protein)}
                  {proteinTarget ? <small> / {proteinTarget} g</small> : ' g'}
                </b>
              </div>
              <div className={st.bar} data-p>
                <motion.i initial={{ width: 0 }} animate={{ width: `${pPct * 100}%` }} transition={{ type: 'spring', stiffness: 120, damping: 20 }} />
              </div>
            </div>
          </div>

          <div className={st.chips}>
            {d.weight && (
              <span>
                <Scale size={13} /> {d.weight} lbs
              </span>
            )}
            {d.water > 0 && (
              <span>
                <Droplet size={13} /> {(d.water / 1000).toFixed(1)} L
              </span>
            )}
            {day?.sleep !== undefined && (
              <span>
                <Moon size={13} /> {day.sleep}h sleep
              </span>
            )}
            {day?.energy !== undefined && (
              <span>
                <Zap size={13} /> {LEVELS[day.energy - 1]} energy
              </span>
            )}
            {day?.mood !== undefined && (
              <span>
                <Smile size={13} /> {LEVELS[day.mood - 1]} mood
              </span>
            )}
            {day?.steps ? (
              <span>
                <Footprints size={13} /> {fmtNumber(day.steps)} steps
              </span>
            ) : null}
          </div>

          {d.sessions.map((s) => (
            <button key={s.id} type="button" className={st.session} onClick={() => onSession(s.id)}>
              <Dumbbell size={16} />
              <b>{s.name}</b>
              <span>{fmtMinutes(sessionDuration(s))}</span>
              <ChevronRight size={16} />
            </button>
          ))}

          {MEALS.map((m) => {
            const items = d.food.filter((f) => f.meal === m)
            if (!items.length) return null
            return (
              <div key={m} className={st.meal}>
                <div className={st.mealHead}>
                  <span>{m === 'snack' ? 'Snacks' : m[0].toUpperCase() + m.slice(1)}</span>
                  <b className="num">{fmtNumber(Math.round(totals(items).kcal))}</b>
                </div>
                {items.map((f) => (
                  <div key={f.id} className={st.food}>
                    <span>{f.name}</span>
                    <small className="num">{fmtNumber(Math.round(f.kcal * f.servings))}</small>
                  </div>
                ))}
              </div>
            )
          })}
        </>
      )}
    </motion.div>
  )
}
