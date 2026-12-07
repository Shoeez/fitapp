import { useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { ChevronLeft, Trash2 } from 'lucide-react'
import { db } from '../../db/db'
import { getExercise, imageUrl } from '../../db/exercises'
import { BarHeader, Button, Empty, IconButton, Page, Sheet, ui, cx } from '../../components/ui'
import { fmtDate, fmtMinutes } from '../../lib/date'
import { doneSets, fmtNumber, sessionDuration, sessionVolume } from '../../lib/stats'
import st from './Progress.module.css'

export default function SessionPage() {
  const { id } = useParams()
  const nav = useNavigate()
  const s = useLiveQuery(() => (id ? db.sessions.get(id) : undefined), [id])
  const [confirm, setConfirm] = useState(false)
  const back = (
    <IconButton aria-label="Back" onClick={() => (history.length > 1 ? nav(-1) : nav('/progress'))}>
      <ChevronLeft size={22} />
    </IconButton>
  )
  if (s === undefined)
    return (
      <Page>
        <BarHeader left={back} />
      </Page>
    )
  if (!s)
    return (
      <Page>
        <BarHeader left={back} />
        <Empty title="Workout not found" />
      </Page>
    )
  return (
    <Page>
      <BarHeader
        left={back}
        right={
          <IconButton aria-label="Delete workout" onClick={() => setConfirm(true)}>
            <Trash2 size={18} />
          </IconButton>
        }
      />
      <div className={ui.eyebrow}>{fmtDate(s.startedAt, { weekday: 'long', month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit' })}</div>
      <h1 className={ui.title} style={{ marginBottom: 20 }}>
        {s.name}
      </h1>
      <div className={st.stats}>
        <div>
          <div className={cx(st.statNum, 'num')}>{fmtMinutes(sessionDuration(s))}</div>
          <div className={ui.rowSub}>Duration</div>
        </div>
        <div>
          <div className={cx(st.statNum, 'num')}>{doneSets(s)}</div>
          <div className={ui.rowSub}>Sets</div>
        </div>
        <div>
          <div className={cx(st.statNum, 'num')}>{fmtNumber(sessionVolume(s))}</div>
          <div className={ui.rowSub}>lbs volume</div>
        </div>
      </div>
      <div className={ui.stack} style={{ marginTop: 20 }}>
        {s.exercises.map((ex, i) => {
          const e = getExercise(ex.exerciseId)
          if (!e) return null
          return (
            <div key={i} className={ui.card} style={{ padding: 16 }}>
              <button type="button" className={ui.row} style={{ padding: 0, minHeight: 0, marginBottom: 12 }} onClick={() => nav(`/train/exercise/${e.id}`)}>
                <img className={ui.thumb} src={imageUrl(e.images[0])} alt="" style={{ width: 40, height: 40 }} />
                <div className={ui.rowMain}>
                  <div className={ui.rowTitle}>{e.name}</div>
                  <div className={ui.rowSub}>{ex.sets.length} sets</div>
                </div>
              </button>
              {ex.sets.map((set, j) => (
                <div key={j} style={{ display: 'flex', justifyContent: 'space-between', padding: '6px 0', borderTop: '1px solid var(--hairline)' }}>
                  <span className={ui.muted}>Set {j + 1}</span>
                  <span className="num" style={{ fontWeight: 500 }}>
                    {e.kind === 'reps'
                      ? set.weight
                        ? `${set.weight} lbs × ${set.reps ?? 0}`
                        : `${set.reps ?? 0} reps`
                      : `${set.reps ?? 0} ${e.kind === 'time' ? 'sec' : 'min'}`}
                  </span>
                </div>
              ))}
            </div>
          )
        })}
      </div>
      <Sheet open={confirm} onClose={() => setConfirm(false)} title="Delete this workout?">
        <p className={ui.muted} style={{ marginBottom: 20 }}>
          This removes it from your history and stats.
        </p>
        <Button
          variant="danger"
          block
          onClick={async () => {
            await db.sessions.delete(s.id)
            nav('/progress', { replace: true })
          }}
        >
          Delete
        </Button>
      </Sheet>
    </Page>
  )
}
