import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { ArrowDown, ArrowUp, ChevronLeft, Plus, Trash2 } from 'lucide-react'
import { db, uid } from '../../db/db'
import { getExercise, imageUrl } from '../../db/exercises'
import type { Routine, RoutineItem } from '../../db/types'
import { BarHeader, Button, IconButton, Page, Sheet, Stepper, ui, cx } from '../../components/ui'
import ExercisePicker from '../../components/ExercisePicker'
import { WEEKDAYS_SHORT } from '../../lib/date'
import st from './RoutineEditor.module.css'

const DAY_ORDER = [1, 2, 3, 4, 5, 6, 0]
const fmtRest = (s: number) => (s === 0 ? 'None' : s < 60 ? `${s}s` : `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`)

export default function RoutineEditor() {
  const { id } = useParams()
  const nav = useNavigate()
  const isNew = id === 'new'
  const [loaded, setLoaded] = useState(isNew)
  const [name, setName] = useState('')
  const [days, setDays] = useState<number[]>([])
  const [items, setItems] = useState<RoutineItem[]>([])
  const [existing, setExisting] = useState<Routine | null>(null)
  const [picker, setPicker] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)

  useEffect(() => {
    if (isNew || !id) return
    db.routines.get(id).then((r) => {
      if (r) {
        setExisting(r)
        setName(r.name)
        setDays(r.days)
        setItems(r.items)
      }
      setLoaded(true)
    })
  }, [id, isNew])

  const update = (i: number, patch: Partial<RoutineItem>) => setItems((list) => list.map((it, j) => (j === i ? { ...it, ...patch } : it)))
  const move = (i: number, d: number) =>
    setItems((list) => {
      const j = i + d
      if (j < 0 || j >= list.length) return list
      const next = [...list]
      ;[next[i], next[j]] = [next[j], next[i]]
      return next
    })
  const add = (ids: string[]) =>
    setItems((list) => [
      ...list,
      ...ids.map((eid) => {
        const e = getExercise(eid)!
        return { exerciseId: eid, sets: e.sets, reps: e.reps, rest: e.rest }
      }),
    ])

  const canSave = name.trim().length > 0 && items.length > 0
  const save = async () => {
    if (!canSave) return
    const now = Date.now()
    if (existing) {
      await db.routines.update(existing.id, { name: name.trim(), days, items, updatedAt: now })
    } else {
      const count = await db.routines.count()
      await db.routines.add({ id: uid(), name: name.trim(), days, items, order: count, createdAt: now, updatedAt: now })
    }
    nav('/train', { replace: true })
  }
  const remove = async () => {
    if (existing) await db.routines.delete(existing.id)
    nav('/train', { replace: true })
  }

  if (!loaded) return null

  return (
    <Page bare>
      <BarHeader
        left={
          <IconButton aria-label="Back" onClick={() => nav(-1)}>
            <ChevronLeft size={22} />
          </IconButton>
        }
        title={isNew ? 'New routine' : 'Edit routine'}
        right={
          <Button small variant={canSave ? 'accent' : 'secondary'} onClick={save} disabled={!canSave}>
            Save
          </Button>
        }
      />

      <label className={ui.field}>
        <span className={ui.fieldLabel}>Name</span>
        <input className={ui.input} value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Upper body" maxLength={40} />
      </label>

      <div className={ui.field}>
        <span className={ui.fieldLabel}>Scheduled days</span>
        <div className={st.days}>
          {DAY_ORDER.map((d) => {
            const on = days.includes(d)
            return (
              <button
                key={d}
                type="button"
                aria-pressed={on}
                className={cx(st.dayBtn, on && st.dayOn)}
                onClick={() => setDays((x) => (on ? x.filter((y) => y !== d) : [...x, d]))}
              >
                {WEEKDAYS_SHORT[d].slice(0, 2)}
              </button>
            )
          })}
        </div>
      </div>

      <div className={st.listHead}>
        <span className={ui.fieldLabel}>Exercises</span>
        <span className={ui.fieldLabel}>{items.length}</span>
      </div>
      <div className={ui.stack}>
        {items.map((it, i) => {
          const e = getExercise(it.exerciseId)
          if (!e) return null
          return (
            <div key={`${it.exerciseId}-${i}`} className={cx(ui.card, st.item)}>
              <div className={st.itemHead}>
                <img className={ui.thumb} src={imageUrl(e.images[0])} alt="" />
                <div className={ui.rowMain}>
                  <div className={ui.rowTitle}>{e.name}</div>
                  <div className={ui.rowSub}>{e.equipment}</div>
                </div>
                <div className={st.itemTools}>
                  <IconButton plain aria-label="Move up" onClick={() => move(i, -1)} disabled={i === 0} style={{ width: 34, height: 34 }}>
                    <ArrowUp size={16} />
                  </IconButton>
                  <IconButton plain aria-label="Move down" onClick={() => move(i, 1)} disabled={i === items.length - 1} style={{ width: 34, height: 34 }}>
                    <ArrowDown size={16} />
                  </IconButton>
                  <IconButton plain aria-label="Remove" onClick={() => setItems((l) => l.filter((_, j) => j !== i))} style={{ width: 34, height: 34 }}>
                    <Trash2 size={16} />
                  </IconButton>
                </div>
              </div>
              <div className={st.params}>
                <div className={st.param}>
                  <span className={ui.rowSub}>Sets</span>
                  <Stepper value={it.sets} min={1} max={10} onChange={(v) => update(i, { sets: v })} />
                </div>
                <div className={st.param}>
                  <span className={ui.rowSub}>{e.kind === 'reps' ? 'Reps' : 'Target'}</span>
                  <input className={cx(ui.input, st.repsInput)} value={it.reps} onChange={(ev) => update(i, { reps: ev.target.value })} maxLength={12} />
                </div>
                <div className={st.param}>
                  <span className={ui.rowSub}>Rest</span>
                  <Stepper value={it.rest} min={0} max={300} step={15} onChange={(v) => update(i, { rest: v })} format={fmtRest} />
                </div>
              </div>
            </div>
          )
        })}
        <Button variant="secondary" block onClick={() => setPicker(true)}>
          <Plus size={18} /> Add exercises
        </Button>
        {existing && (
          <Button variant="ghost" block onClick={() => setConfirmDelete(true)} style={{ color: 'var(--bad)', marginTop: 8 }}>
            Delete routine
          </Button>
        )}
      </div>

      <ExercisePicker open={picker} onClose={() => setPicker(false)} onDone={add} />
      <Sheet open={confirmDelete} onClose={() => setConfirmDelete(false)} title="Delete this routine?">
        <p className={ui.muted} style={{ marginBottom: 20 }}>
          Past workouts stay in your history.
        </p>
        <Button variant="danger" block onClick={remove}>
          Delete
        </Button>
      </Sheet>
    </Page>
  )
}
