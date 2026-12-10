import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { AlertTriangle, PlayCircle } from 'lucide-react'
import { VIDEOS, ytSearch } from '../data/videos'
import VideoDemo from './VideoDemo'
import { db } from '../db/db'
import { categoryLabel, muscleLabel } from '../db/exercises'
import type { Exercise } from '../db/types'
import { relativeDay } from '../lib/date'
import Demo from './Demo'
import ExerciseProgress from './ExerciseProgress'
import { ui } from './ui'
import st from './ExerciseInfo.module.css'

const restLabel = (s: number) => (s >= 60 ? `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}` : `${s}s`)

export default function ExerciseInfo({ exercise: e, compact }: { exercise: Exercise; compact?: boolean }) {
  const vids = VIDEOS[e.id]
  const [video, setVideo] = useState(false)
  const history = useLiveQuery(async () => {
    const done = await db.sessions.where('status').equals('done').reverse().sortBy('startedAt')
    const hits = done
      .map((s) => ({ s, ex: s.exercises.find((x) => x.exerciseId === e.id) }))
      .filter((x) => x.ex && x.ex.sets.some((y) => y.done))
    return hits.slice(0, 5)
  }, [e.id])

  const best =
    e.kind === 'reps'
      ? history
          ?.flatMap((h) => h.ex!.sets)
          .filter((x) => x.weight)
          .sort((a, b) => (b.weight ?? 0) - (a.weight ?? 0))[0]
      : undefined

  const unit = e.kind === 'reps' ? 'reps' : e.kind === 'time' ? 'sec' : 'min'

  return (
    <div>
      {vids && (
        <div className={st.seg} role="tablist" aria-label="Demo type">
          <button type="button" role="tab" aria-selected={!video} onClick={() => setVideo(false)}>
            Pictures
          </button>
          <button type="button" role="tab" aria-selected={video} onClick={() => setVideo(true)}>
            Video
          </button>
        </div>
      )}
      {video && vids ? <VideoDemo ids={vids} name={e.name} /> : <Demo exercise={e} compact={compact} />}
      {!vids && (
        <a className={st.video} href={ytSearch(e.name)} target="_blank" rel="noreferrer">
          <PlayCircle size={17} /> Watch form videos on YouTube
        </a>
      )}
      <div className={st.tags}>
        <span>{categoryLabel(e.category)}</span>
        <span>{e.equipment}</span>
        <span style={{ textTransform: 'capitalize' }}>{e.level}</span>
      </div>

      <div className={st.stats}>
        <div>
          <div className={st.statNum}>{e.sets}</div>
          <div className={ui.rowSub}>Sets</div>
        </div>
        <div>
          <div className={st.statNum}>{e.reps}</div>
          <div className={ui.rowSub}>{e.kind === 'reps' ? 'Reps' : 'Target'}</div>
        </div>
        <div>
          <div className={st.statNum}>{e.rest ? restLabel(e.rest) : '—'}</div>
          <div className={ui.rowSub}>Rest</div>
        </div>
      </div>

      <h3 className={st.h}>Muscles</h3>
      <div className={st.muscles}>
        {e.primary.map((m) => (
          <span key={m} className={st.primary}>
            {muscleLabel(m)}
          </span>
        ))}
        {e.secondary.map((m) => (
          <span key={m}>{muscleLabel(m)}</span>
        ))}
      </div>

      <h3 className={st.h}>How to do it</h3>
      <ol className={st.steps}>
        {e.instructions.map((t, i) => (
          <li key={i}>
            <span className={st.stepNum}>{i + 1}</span>
            <p>{t}</p>
          </li>
        ))}
      </ol>

      {e.mistakes.length > 0 && (
        <>
          <h3 className={st.h}>Common mistakes</h3>
          <div className={ui.list}>
            {e.mistakes.map((m) => (
              <div key={m} className={ui.row} style={{ minHeight: 52 }}>
                <AlertTriangle size={16} color="var(--accent)" style={{ flexShrink: 0 }} />
                <div className={ui.rowMain} style={{ whiteSpace: 'normal' }}>
                  {m}
                </div>
              </div>
            ))}
          </div>
        </>
      )}

      {!compact && history && history.length > 0 && (
        <>
          <h3 className={st.h}>Your history</h3>
          {e.kind === 'reps' && <ExerciseProgress id={e.id} />}
          <div className={ui.list}>
            {best && (
              <div className={ui.row}>
                <div className={ui.rowMain}>
                  <div className={ui.rowTitle}>Heaviest set</div>
                </div>
                <div className="num" style={{ fontWeight: 600 }}>
                  {best.weight} lbs × {best.reps}
                </div>
              </div>
            )}
            {history.map(({ s, ex }) => (
              <div key={s.id} className={ui.row}>
                <div className={ui.rowMain}>
                  <div className={ui.rowTitle}>{relativeDay(s.startedAt)}</div>
                  <div className={ui.rowSub}>{s.name}</div>
                </div>
                <div className={`${ui.small} num`} style={{ color: 'var(--text-2)', textAlign: 'right' }}>
                  {ex!.sets
                    .filter((x) => x.done)
                    .map((x) => (e.kind === 'reps' && x.weight ? `${x.weight}×${x.reps}` : `${x.reps} ${unit}`))
                    .join(', ')}
                </div>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  )
}
