import { useMemo, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { Beef, Droplet, Flame, Minus, Plus, Trash2, Wheat } from 'lucide-react'
import { db } from '../../db/db'
import type { FoodEntry, MealType } from '../../db/types'
import { Button, Header, IconButton, Page, Sheet, Stepper, cx, ui } from '../../components/ui'
import { Arc, MiniBar } from '../../components/gauges'
import { addDays, dayKey, fmtDate, startOfWeek } from '../../lib/date'
import { fmtNumber } from '../../lib/stats'
import { totals, useDayFood, useTargets } from '../../lib/profile'
import { useSettings } from '../../lib/settings'
import AddFoodSheet, { MEALS } from './AddFoodSheet'
import st from './Food.module.css'

export default function FoodPage() {
  const [date, setDate] = useState(dayKey())
  const [adding, setAdding] = useState<MealType | null | false>(false)
  const [editing, setEditing] = useState<FoodEntry | null>(null)
  const [editServings, setEditServings] = useState(1)
  const { t } = useTargets()
  const settings = useSettings()
  const entries = useDayFood(date)
  const water = useLiveQuery(() => db.water.get(date), [date])
  const weekFood = useLiveQuery(() => {
    const from = dayKey(startOfWeek())
    const to = dayKey(addDays(startOfWeek(), 6))
    return db.food.where('date').between(from, to, true, true).toArray()
  }, [])

  const tot = totals(entries ?? [])
  const target = t?.kcal ?? 2000
  const left = Math.round(target - tot.kcal)
  const over = left < 0

  const days = Array.from({ length: 7 }, (_, i) => addDays(startOfWeek(), i))
  const kcalByDay = useMemo(() => {
    const m = new Map<string, number>()
    for (const f of weekFood ?? []) m.set(f.date, (m.get(f.date) ?? 0) + f.kcal * f.servings)
    return m
  }, [weekFood])

  const ml = water?.ml ?? 0
  const waterGoal = t?.waterMl ?? settings.waterGoalMl
  const addWater = (n: number) => db.water.put({ date, ml: Math.max(0, ml + n * settings.glassMl) })

  const macros = [
    { key: 'protein', label: 'Protein', icon: Beef, val: tot.protein, goal: t?.protein ?? 140, color: 'var(--protein)' },
    { key: 'carbs', label: 'Carbs', icon: Wheat, val: tot.carbs, goal: t?.carbs ?? 200, color: 'var(--carbs)' },
    { key: 'fat', label: 'Fat', icon: Flame, val: tot.fat, goal: t?.fat ?? 60, color: 'var(--fatc)' },
  ]

  return (
    <Page tone="sage">
      <Header eyebrow={date === dayKey() ? 'Today' : fmtDate(new Date(date + 'T12:00'), { weekday: 'long', month: 'short', day: 'numeric' })} title="Food" />

      <div className={st.dates}>
        {days.map((d) => {
          const k = dayKey(d)
          const on = k === date
          const kc = kcalByDay.get(k) ?? 0
          const future = d > new Date()
          return (
            <button key={k} type="button" className={cx(st.date, on && st.dateOn)} onClick={() => !future && setDate(k)} disabled={future} aria-pressed={on}>
              <span className={st.dateName}>{fmtDate(d, { weekday: 'short' })}</span>
              <span className={cx(st.dateNum, 'num')}>{d.getDate()}</span>
              <span className={st.dateDot} data-state={kc === 0 ? 'none' : kc > target + 100 ? 'over' : 'ok'} />
            </button>
          )
        })}
      </div>

      <div className={st.hero}>
        <div className={st.heroSide}>
          <div className={cx(st.heroSideNum, 'num')}>{fmtNumber(target)}</div>
          <div className={ui.rowSub}>Target</div>
        </div>
        <Arc value={tot.kcal / target} size={196} stroke={7} color={over ? 'var(--pink)' : '#fff'}>
          <Flame size={18} color="var(--text-2)" />
          <div className={cx(st.heroNum, 'num')}>{fmtNumber(Math.round(tot.kcal))}</div>
          <div className={ui.rowSub}>kcal eaten</div>
        </Arc>
        <div className={st.heroSide}>
          <div className={cx(st.heroSideNum, 'num')} style={{ color: over ? 'var(--pink)' : undefined }}>
            {fmtNumber(Math.abs(left))}
          </div>
          <div className={ui.rowSub}>{over ? 'Over' : 'Left'}</div>
        </div>
      </div>

      <div className={st.macros}>
        {macros.map((m) => (
          <div key={m.key} className={cx(ui.card, st.macro)}>
            <m.icon size={20} color={m.color} />
            <div className={st.macroLabel}>{m.label}</div>
            <MiniBar value={m.val / m.goal} color={m.color} />
            <div className={cx(st.macroVal, 'num')}>
              {Math.round(m.val)}g <span>/ {m.goal}g</span>
            </div>
          </div>
        ))}
      </div>

      <div className={cx(ui.card, st.water)}>
        <span className={ui.iconCircle} style={{ color: 'var(--water)' }}>
          <Droplet size={19} />
        </span>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontWeight: 600 }}>Water</div>
          <div className={ui.rowSub}>
            <span className="num">{fmtNumber(ml)}</span> / {fmtNumber(waterGoal)} ml
          </div>
          <div style={{ marginTop: 8 }}>
            <MiniBar value={ml / waterGoal} color="var(--water)" />
          </div>
        </div>
        <IconButton aria-label="Remove a glass" onClick={() => addWater(-1)} disabled={ml === 0}>
          <Minus size={18} />
        </IconButton>
        <IconButton aria-label="Add a glass" onClick={() => addWater(1)} style={{ background: 'var(--water-soft)', color: 'var(--water)' }}>
          <Plus size={18} />
        </IconButton>
      </div>

      {MEALS.map((meal) => {
        const list = (entries ?? []).filter((e) => e.meal === meal.id)
        const kc = Math.round(totals(list).kcal)
        return (
          <section key={meal.id} className={st.meal}>
            <div className={st.mealHead}>
              <h2>{meal.label}</h2>
              <span className={cx(ui.muted, 'num')}>{kc ? `${fmtNumber(kc)} kcal` : ''}</span>
            </div>
            <div className={cx(ui.card, st.mealCard)}>
              {list.map((e) => (
                <button
                  key={e.id}
                  type="button"
                  className={st.entry}
                  onClick={() => {
                    setEditing(e)
                    setEditServings(e.servings)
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
                </button>
              ))}
              <button type="button" className={st.addRow} onClick={() => setAdding(meal.id)}>
                <Plus size={17} /> Add {meal.label.toLowerCase()}
              </button>
            </div>
          </section>
        )
      })}

      <AddFoodSheet open={adding !== false} onClose={() => setAdding(false)} date={date} meal={adding || undefined} />

      <Sheet open={!!editing} onClose={() => setEditing(null)} title={editing?.name}>
        {editing && (
          <>
            <div className={st.pickedKcal}>
              <span className="num">{Math.round(editing.kcal * editServings)}</span>
              <small>kcal</small>
            </div>
            <div className={st.servingsRow}>
              <span>Servings of {editing.serving}</span>
              <Stepper value={editServings} min={0.25} max={10} step={0.25} onChange={setEditServings} format={(v) => (v % 1 ? v.toFixed(2).replace(/0$/, '') : v)} />
            </div>
            <div className={ui.stack} style={{ marginTop: 20 }}>
              <Button
                variant="primary"
                block
                onClick={async () => {
                  await db.food.update(editing.id, { servings: editServings })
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
