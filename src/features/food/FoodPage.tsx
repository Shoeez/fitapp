import { useEffect, useMemo, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { AnimatePresence, motion } from 'motion/react'
import { Bookmark, CalendarDays, MoreHorizontal, ArrowRightLeft, Camera, ScanBarcode, ChevronLeft, ChevronRight, CopyPlus, Plus, Trash2 } from 'lucide-react'
import { db, uid } from '../../db/db'
import type { FoodEntry, MealType } from '../../db/types'
import { Button, Chips, IconButton, Page, Sheet, cx, ui } from '../../components/ui'
import ServingPicker from './ServingPicker'
import { RangeBar } from '../../components/gauges'
import { Num, Reveal } from '../../components/motion'
import { DAY, addDays, dayKey, fmtDate, startOfWeek } from '../../lib/date'
import { fmtNumber } from '../../lib/stats'
import { totals, useDayFood, useTargets } from '../../lib/profile'
import { useSettings } from '../../lib/settings'
import AddFoodSheet, { MEALS } from './AddFoodSheet'
import QuickLog from './QuickLog'
import WaterSheet from './WaterSheet'
import FastCard from './FastCard'
import { saveMeal } from '../../lib/meals'
import st from './Food.module.css'

type DayState = 'ok' | 'over' | 'partial' | 'none' | 'future'

const weekNo = (d: Date) => {
  const jan1 = new Date(d.getFullYear(), 0, 1)
  return Math.ceil(((d.getTime() - jan1.getTime()) / DAY + ((jan1.getDay() + 6) % 7) + 1) / 7)
}

export default function FoodPage() {
  const [date, setDate] = useState(dayKey())
  const [weekOff, setWeekOff] = useState(0)
  const [dir, setDir] = useState(0)
  const [view, setView] = useState<'left' | 'eaten'>(() => (localStorage.getItem('kcal-view') === 'eaten' ? 'eaten' : 'left'))
  useEffect(() => localStorage.setItem('kcal-view', view), [view])
  const [adding, setAdding] = useState<MealType | null | false>(false)
  const [editing, setEditing] = useState<FoodEntry | null>(null)
  const [editServings, setEditServings] = useState(1)
  const [editMeal, setEditMeal] = useState<MealType>('breakfast')
  const [searchQ, setSearchQ] = useState('')
  const [scanTop, setScanTop] = useState(false)
  const [waterOpen, setWaterOpen] = useState(false)
  const [savedNote, setSavedNote] = useState('')
  const [mealMenu, setMealMenu] = useState<MealType | null>(null)
  const note = (s: string) => {
    setSavedNote(s)
    setTimeout(() => setSavedNote(''), 3200)
  }
  const { t } = useTargets()
  const settings = useSettings()
  const entries = useDayFood(date)
  const water = useLiveQuery(() => db.water.get(date), [date])
  const weekStart = useMemo(() => addDays(startOfWeek(), weekOff * 7), [weekOff])
  // enough history for the streak plus the viewed week
  const history = useLiveQuery(() => {
    const from = dayKey(Math.min(weekStart.getTime(), Date.now() - 45 * DAY))
    return db.food.where('date').aboveOrEqual(from).toArray()
  }, [weekStart])

  const tot = totals(entries ?? [])
  const target = t?.kcal ?? 2000
  const left = Math.round(target - tot.kcal)
  const over = left < 0
  const todayKey = dayKey()
  const isToday = date === todayKey

  const kcalByDay = useMemo(() => {
    const m = new Map<string, number>()
    for (const f of history ?? []) m.set(f.date, (m.get(f.date) ?? 0) + f.kcal * f.servings)
    return m
  }, [history])

  const stateOf = (k: string): DayState => {
    if (k > todayKey) return 'future'
    const kc = kcalByDay.get(k) ?? 0
    if (!kc) return 'none'
    if (kc > target + 100) return 'over'
    if (k !== todayKey && kc < target * 0.6) return 'partial'
    return k === todayKey ? 'partial' : 'ok'
  }

  // consecutive on-target days ending yesterday
  let streak = 0
  for (let i = 1; i < 45; i++) {
    if (stateOf(dayKey(Date.now() - i * DAY)) === 'ok') streak++
    else break
  }

  const days = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i))
  // current week shows a rolling 7 days so Monday is not empty
  const trendDays = weekOff === 0 ? Array.from({ length: 7 }, (_, i) => addDays(new Date(), i - 6)) : days
  const weekVals = trendDays.map((d) => ({ d, k: dayKey(d), v: kcalByDay.get(dayKey(d)) ?? 0 }))
  const logged = weekVals.filter((x) => x.v > 0 && x.k < todayKey)
  const weekAvg = logged.length ? logged.reduce((n, x) => n + x.v, 0) / logged.length : 0
  const chartMax = Math.max(target * 1.3, ...weekVals.map((x) => x.v))

  const ml = water?.ml ?? 0
  const waterGoal = t?.waterMl ?? settings.waterGoalMl

  const macros = [
    { key: 'protein', label: 'Protein', val: tot.protein, goal: t?.protein ?? 140, color: 'var(--protein)', note: 'Keeps you full and protects muscle' },
    { key: 'carbs', label: 'Carbs', val: tot.carbs, goal: t?.carbs ?? 200, color: 'var(--carbs)', note: 'Fuel for training' },
    { key: 'fat', label: 'Fat', val: tot.fat, goal: t?.fat ?? 60, color: 'var(--fatc)', note: 'Small amounts, big calories' },
  ]

  const sentence = (() => {
    if (!isToday) {
      if (!tot.kcal) return 'Nothing logged this day.'
      return over ? `${fmtNumber(-left)} over the ${fmtNumber(target)} target.` : `${fmtNumber(Math.round(tot.kcal))} eaten of ${fmtNumber(target)}. A solid day.`
    }
    if (!tot.kcal) return streak > 1 ? `You've been on target ${streak} days in a row. Keep it going.` : `Your target is ${fmtNumber(target)} for a steady deficit.`
    if (over) return `${fmtNumber(-left)} past the target. Your weekly average matters more than one day.`
    return streak > 1 ? `${fmtNumber(Math.round(tot.kcal))} eaten so far. On target ${streak} days in a row.` : `${fmtNumber(Math.round(tot.kcal))} eaten of ${fmtNumber(target)} so far.`
  })()

  // a gentle push when the day has gone quiet, eating regularly keeps evening hunger down
  const nudge = (() => {
    if (!isToday) return null
    const h = new Date().getHours()
    if (h < 9 || h > 21) return null
    const last = Math.max(0, ...(entries ?? []).map((e) => e.at))
    const since = last ? (Date.now() - last) / 3_600_000 : null
    if (since === null && h >= 11) return { title: 'Nothing logged yet today', body: 'Eat something with protein soon so dinner doesn’t turn into a free for all.' }
    if (since !== null && since >= 4.5 && left > 300) return { title: `${Math.floor(since)} hours since you ate`, body: `You have ${fmtNumber(left)} kcal left. A snack like Greek yogurt or eggs keeps you steady.` }
    return null
  })()

  const go = (n: number) => {
    setDir(n)
    setWeekOff((w) => Math.min(0, w + n))
  }

  return (
    <Page tone="sage">
      <div className={st.weekNav}>
        <IconButton plain aria-label="Previous week" onClick={() => go(-1)}>
          <ChevronLeft size={22} />
        </IconButton>
        <div className={st.weekTitle}>
          {fmtDate(weekStart, { month: 'short' })}, Week {weekNo(weekStart)}
        </div>
        <IconButton plain aria-label="Next week" onClick={() => go(1)} disabled={weekOff === 0}>
          <ChevronRight size={22} />
        </IconButton>
        <div className={st.topBtns}>
          <button type="button" className={st.topBtn} aria-label="Scan a barcode" onClick={() => {
            setScanTop(true)
            setAdding(null)
          }}>
            <ScanBarcode size={18} />
          </button>
          {/* the native date picker sits on top of the icon so a tap opens it */}
          <label className={st.topBtn} aria-label="Pick a date">
            <CalendarDays size={18} />
            <input
              type="date"
              className={st.dateInput}
              max={todayKey}
              value={date}
              onChange={(e) => {
                const v = e.target.value
                if (!v || v > todayKey) return
                const off = Math.round((startOfWeek(new Date(v + 'T12:00')).getTime() - startOfWeek().getTime()) / (7 * DAY))
                setDir(off < weekOff ? -1 : 1)
                setWeekOff(off)
                setDate(v)
              }}
            />
          </label>
        </div>
      </div>

      <div className={st.daysWrap}>
        <AnimatePresence mode="popLayout" initial={false} custom={dir}>
          <motion.div
            key={weekOff}
            className={st.days}
            custom={dir}
            initial={{ x: dir * 60, opacity: 0 }}
            animate={{ x: 0, opacity: 1 }}
            exit={{ x: dir * -60, opacity: 0 }}
            transition={{ type: 'spring', stiffness: 380, damping: 34 }}
          >
            {days.map((d) => {
              const k = dayKey(d)
              const state = stateOf(k)
              const on = k === date
              return (
                <button key={k} type="button" className={st.day} onClick={() => state !== 'future' && setDate(k)} disabled={state === 'future'} aria-pressed={on}>
                  <span className={st.dayName}>{fmtDate(d, { weekday: 'narrow' })}</span>
                  <motion.span className={st.circle} data-state={state} data-today={k === todayKey || undefined} whileTap={{ scale: 0.85 }}>
                    {on && <motion.span layoutId="food-day" className={st.circleSel} transition={{ type: 'spring', stiffness: 500, damping: 34 }} />}
                    <span className={cx(st.circleNum, 'num')} data-on={on || undefined}>
                      {d.getDate()}
                    </span>
                  </motion.span>
                </button>
              )
            })}
          </motion.div>
        </AnimatePresence>
      </div>

      <section className={st.hero}>
        <div className={st.heroHead}>
          <div className={st.kicker}>{isToday ? 'Today' : fmtDate(new Date(date + 'T12:00'), { weekday: 'long', month: 'short', day: 'numeric' })}</div>
          <div className={st.seg} role="tablist" aria-label="Show calories">
            {(['left', 'eaten'] as const).map((m) => (
              <button key={m} type="button" role="tab" aria-selected={view === m} onClick={() => setView(m)}>
                {view === m && <motion.span layoutId="kcal-seg" className={st.segOn} transition={{ type: 'spring', bounce: 0.15, duration: 0.35 }} />}
                <span>{m === 'left' ? 'Remaining' : 'Consumed'}</span>
              </button>
            ))}
          </div>
        </div>
        <div className={st.heroNum} data-over={(view === "left" && over) || undefined}>
          <Num value={view === 'left' ? Math.abs(left) : Math.round(tot.kcal)} />
          <span>{view === 'left' ? (over ? 'kcal over' : 'kcal left') : 'kcal eaten'}</span>
        </div>
        <p className={st.heroSentence}>{sentence}</p>
      </section>

      <QuickLog date={date} onSearch={(q) => { setSearchQ(q); setAdding(null) }} />
      {nudge && (
        <Reveal i={1}>
          <div className={st.nudge}>
            <b>{nudge.title}</b>
            <span>{nudge.body}</span>
          </div>
        </Reveal>
      )}

      <Reveal i={1}>
        <div className={cx(ui.card, st.trend)}>
          <div className={st.trendHead}>
            <div>
              <div className={st.kicker}>{weekOff === 0 ? 'Last 7 days' : 'Weekly trend'}</div>
              <div className={st.trendNum}>
                {weekAvg ? <Num value={weekAvg} /> : '—'}
                <span>avg kcal / day</span>
              </div>
            </div>
            <span className={st.targetTag}>
              <i /> {fmtNumber(target)}
            </span>
          </div>
          <div className={st.chart}>
            <div className={st.targetLine} style={{ bottom: `calc(24px + (100% - 42px) * ${target / chartMax})` }}>
              <span>goal</span>
            </div>
            {weekVals.map((x, i) => {
              const state = stateOf(x.k)
              const on = x.k === date
              // the part above target sits on top in orange
              const overPart = x.v > target ? (x.v - target) / x.v : 0
              return (
                <button key={x.k} type="button" className={st.col} onClick={() => state !== 'future' && setDate(x.k)} disabled={state === 'future'} aria-label={`${fmtDate(x.d, { weekday: 'long' })}, ${fmtNumber(Math.round(x.v))} kcal`}>
                  <div className={st.barTrack}>
                    {on && x.v > 0 && (
                      <motion.span className={cx(st.barVal, 'num')} style={{ bottom: `calc(${(x.v / chartMax) * 100}% + 6px)` }} initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }}>
                        {fmtNumber(Math.round(x.v))}
                      </motion.span>
                    )}
                    {x.v > 0 ? (
                      <motion.div
                        className={st.bar}
                        data-on={on || undefined}
                        data-today={x.k === todayKey || undefined}
                        initial={{ scaleY: 0 }}
                        animate={{ scaleY: x.v / chartMax }}
                        transition={{ type: 'spring', stiffness: 160, damping: 20, delay: 0.1 + i * 0.04 }}
                      >
                        {overPart > 0 && <span className={st.barOver} style={{ height: `${overPart * 100}%` }} />}
                      </motion.div>
                    ) : (
                      <span className={st.barEmpty} data-future={state === 'future' || undefined} />
                    )}
                  </div>
                  <span className={st.colLabel} data-on={on || undefined}>
                    {fmtDate(x.d, { weekday: 'narrow' })}
                  </span>
                </button>
              )
            })}
          </div>
        </div>
      </Reveal>

      <Reveal i={2}>
        <div className={cx(ui.card, st.macroCard)}>
          {macros.map((m) => {
            const pct = m.goal ? m.val / m.goal : 0
            return (
              <div key={m.key} className={st.mRow}>
                <div className={st.macroTop}>
                  <div>
                    <div className={st.kicker} style={{ color: m.color }}>{m.label}</div>
                    <div className={st.macroNum}>
                      <Num value={m.val} />
                      <span>/ {m.goal} g</span>
                    </div>
                  </div>
                  <div className={st.macroNote}>{pct >= 0.9 && pct <= 1.15 ? 'On target' : pct > 1.15 ? 'Above target' : m.note}</div>
                </div>
                <RangeBar
                  value={Math.min(m.val, m.goal * 1.4)}
                  max={m.goal * 1.4}
                  zones={[
                    { to: m.goal * 0.9, color: 'rgba(255,255,255,0.22)' },
                    { to: m.goal * 1.15, color: m.color },
                    { to: m.goal * 1.4, color: 'var(--over)' },
                  ]}
                />
              </div>
            )
          })}
        </div>
      </Reveal>

      <Reveal i={3}>
        <div className={cx(ui.card, st.water)}>
          <div className={st.macroTop}>
            <div>
              <div className={st.kicker} style={{ color: 'var(--water)' }}>Water</div>
              <div className={st.macroNum}>
                <Num value={ml / 1000} format={(n) => n.toFixed(2).replace(/0$/, '')} />
                <span>/ {(waterGoal / 1000).toFixed(1)} L</span>
              </div>
            </div>
            <div className={st.waterBtns}>
              <button type="button" className={st.waterAdd} onClick={() => setWaterOpen(true)}>
                <Plus size={17} /> Add
              </button>
            </div>
          </div>
          <div className={st.glasses}>
            {Array.from({ length: Math.ceil(waterGoal / settings.glassMl) }, (_, i) => (
              <motion.span
                key={i}
                className={st.glass}
                animate={{ opacity: i < Math.round(ml / settings.glassMl) ? 1 : 0.18, scaleY: i < Math.round(ml / settings.glassMl) ? 1 : 0.6 }}
                transition={{ type: 'spring', stiffness: 400, damping: 22, delay: i * 0.015 }}
              />
            ))}
          </div>
        </div>
      </Reveal>

      {isToday && (
        <Reveal i={3}>
          <FastCard />
        </Reveal>
      )}

      {MEALS.map((meal) => {
        const list = (entries ?? []).filter((e) => e.meal === meal.id)
        const kc = Math.round(totals(list).kcal)
        // the day before's meal, offered as one tap when this one is still empty
        const prevKey = dayKey(addDays(new Date(date + 'T12:00'), -1))
        const prev = list.length ? [] : (history ?? []).filter((e) => e.date === prevKey && e.meal === meal.id)
        return (
          <section key={meal.id} className={st.meal}>
            <div className={st.mealHead}>
              <h2>{meal.label}</h2>
              <span className={st.mealRight}>
                <span className={cx(ui.muted, 'num')}>{kc ? `${fmtNumber(kc)} kcal` : ''}</span>
                {list.length > 0 && (
                  <button type="button" className={st.saveMeal} aria-label={`${meal.label} options`} onClick={() => setMealMenu(meal.id)}>
                    <MoreHorizontal size={16} />
                  </button>
                )}
              </span>
            </div>
            <div className={cx(ui.card, st.mealCard)}>
              <AnimatePresence initial={false}>
              {list.map((e) => (
                <motion.button
                  key={e.id}
                  type="button"
                  layout
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: 'auto' }}
                  exit={{ opacity: 0, height: 0 }}
                  transition={{ type: 'spring', stiffness: 380, damping: 34 }}
                  whileTap={{ scale: 0.98 }}
                  className={st.entry}
                  onClick={() => {
                    setEditing(e)
                    setEditServings(e.servings)
                    setEditMeal(e.meal)
                  }}
                >
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div className={ui.rowTitle}>{e.name}</div>
                    <div className={ui.rowSub}>
                      {e.servings !== 1 ? `${e.servings} × ` : ''}
                      {e.serving}
                    </div>
                  </div>
                  <span className={cx(st.foodKcal, 'num')}>{Math.round(e.kcal * e.servings)}</span>
                </motion.button>
              ))}
              </AnimatePresence>
              {prev.length > 0 && (
                <button
                  type="button"
                  className={st.copyRow}
                  onClick={() => db.food.bulkAdd(prev.map((e, i) => ({ ...e, id: uid(), date, at: Date.now() + i })))}
                >
                  <CopyPlus size={17} />
                  <span>
                    Same as {date === todayKey ? 'yesterday' : 'the day before'}
                    <small>
                      {prev.map((e) => e.name).join(', ')} · {fmtNumber(Math.round(totals(prev).kcal))} kcal
                    </small>
                  </span>
                </button>
              )}
              <div className={st.addBar}>
                <button type="button" className={st.addRow} onClick={() => setAdding(meal.id)}>
                  <Plus size={17} /> Add {meal.label.toLowerCase()}
                </button>
                <button type="button" className={st.addIcon} aria-label={`Scan a barcode for ${meal.label.toLowerCase()}`} onClick={() => { setScanTop(true); setAdding(meal.id) }}>
                  <ScanBarcode size={19} />
                </button>
                <button type="button" className={st.addIcon} aria-label={`Photo of your ${meal.label.toLowerCase()}`} onClick={() => window.dispatchEvent(new CustomEvent('food-photo', { detail: meal.id }))}>
                  <Camera size={19} />
                </button>
              </div>
            </div>
          </section>
        )
      })}

      {savedNote && <div className={ui.toast} role="status">{savedNote}</div>}
      <WaterSheet open={waterOpen} onClose={() => setWaterOpen(false)} date={date} current={ml} />
      <AddFoodSheet open={adding !== false} onClose={() => { setAdding(false); setSearchQ(''); setScanTop(false) }} date={date} meal={adding || undefined} query={searchQ} scan={scanTop} />

      <Sheet open={!!mealMenu} onClose={() => setMealMenu(null)} title={MEALS.find((m) => m.id === mealMenu)?.label}>
        {mealMenu && (() => {
          const list = (entries ?? []).filter((e) => e.meal === mealMenu)
          const label = MEALS.find((m) => m.id === mealMenu)!.label.toLowerCase()
          const copyTo = async (d: string) => {
            await db.food.bulkAdd(list.map((e, i) => ({ ...e, id: uid(), date: d, at: Date.now() + i })))
            setMealMenu(null)
            note(`Copied ${label} to ${d === todayKey ? 'today' : fmtDate(new Date(d + 'T12:00'), { weekday: 'long', month: 'short', day: 'numeric' })}`)
          }
          return (
            <div className={st.mealMenu}>
              {list.length > 1 && (
                <Button
                  variant="secondary"
                  block
                  onClick={async () => {
                    const name = prompt('Name this meal', list.slice(0, 2).map((e) => e.name).join(' + '))
                    if (!name?.trim()) return
                    await saveMeal(name.trim(), list)
                    setMealMenu(null)
                    note(`Saved “${name.trim()}”. Find it under Meals when you add food.`)
                  }}
                >
                  <Bookmark size={17} /> Save as a meal
                </Button>
              )}
              {date !== todayKey && (
                <Button variant="secondary" block onClick={() => copyTo(todayKey)}>
                  <CopyPlus size={17} /> Copy to today
                </Button>
              )}
              <Button variant="secondary" block onClick={() => copyTo(dayKey(new Date(date + 'T12:00').getTime() + DAY))}>
                <CopyPlus size={17} /> Copy to the next day
              </Button>
              <label className={cx(st.pickDay)}>
                <CalendarDays size={17} /> Copy to another day
                <input type="date" className={st.dateInput} onChange={(e) => e.target.value && copyTo(e.target.value)} />
              </label>
              <div className={st.menuLabel}>
                <ArrowRightLeft size={13} /> Move everything to
              </div>
              <div className={st.moveRow}>
                {MEALS.filter((m) => m.id !== mealMenu).map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    className={st.quickChip}
                    onClick={async () => {
                      await Promise.all(list.map((e) => db.food.update(e.id, { meal: m.id })))
                      setMealMenu(null)
                      note(`Moved to ${m.label.toLowerCase()}`)
                    }}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
              <Button
                variant="danger"
                block
                onClick={async () => {
                  if (!confirm(`Remove all ${list.length} items from ${label}?`)) return
                  await db.food.bulkDelete(list.map((e) => e.id))
                  setMealMenu(null)
                }}
              >
                <Trash2 size={17} /> Clear {label}
              </Button>
            </div>
          )
        })()}
      </Sheet>

      <Sheet open={!!editing} onClose={() => setEditing(null)} title={editing?.name}>
        {editing && (
          <>
            <div className={st.pickedKcal}>
              <span className="num">{Math.round(editing.kcal * editServings)}</span>
              <small>kcal</small>
            </div>
            <ServingPicker serving={editing.serving} value={editServings} onChange={setEditServings} />
            <div className={st.menuLabel}>Meal</div>
            <Chips items={MEALS} value={editMeal} onChange={setEditMeal} />
            <div className={ui.stack} style={{ marginTop: 20 }}>
              <Button
                variant="primary"
                block
                onClick={async () => {
                  await db.food.update(editing.id, { servings: editServings, meal: editMeal })
                  setEditing(null)
                }}
              >
                Save
              </Button>
              <Button
                variant="danger"
                block
                onClick={async () => {
                  await db.food.delete(editing.id)
                  setEditing(null)
                }}
              >
                <Trash2 size={17} /> Remove
              </Button>
            </div>
          </>
        )}
      </Sheet>
    </Page>
  )
}
