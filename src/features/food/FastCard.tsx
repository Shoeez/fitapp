import { useEffect, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { motion } from 'motion/react'
import { db } from '../../db/db'
import { cx, ui } from '../../components/ui'
import { celebrate, chime, haptic } from '../../lib/reward'
import st from './Fast.module.css'

type Fast = { start: number | null; goalH: number; done: number }
const GOALS = [12, 14, 16, 18]

const stage = (h: number) =>
  h < 4 ? 'Digesting your last meal' : h < 12 ? 'Blood sugar settling' : h < 16 ? 'Burning more stored fat' : 'Deep in the fast, drink water'

// optional time restricted eating, the ring fills toward the chosen window
export default function FastCard() {
  const f = useLiveQuery(async () => ((await db.kv.get('fast'))?.value as Fast | undefined) ?? { start: null, goalH: 16, done: 0 }, [])
  const [now, setNow] = useState(Date.now())
  useEffect(() => {
    if (!f?.start) return
    const t = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(t)
  }, [f?.start])
  if (!f) return null
  const put = (v: Fast) => db.kv.put({ key: 'fast', value: v })
  const el = f.start ? (now - f.start) / 3600000 : 0
  const pct = Math.min(1, el / f.goalH)
  const hh = Math.floor(el)
  const mm = Math.floor((el - hh) * 60)
  const ss = Math.floor(((el - hh) * 60 - mm) * 60)
  const R = 46
  const C = 2 * Math.PI * R
  return (
    <div className={cx(ui.card, st.card)}>
      <div className={st.ring}>
        <svg viewBox="0 0 110 110">
          <circle cx="55" cy="55" r={R} className={st.track} />
          <motion.circle cx="55" cy="55" r={R} className={st.fill} strokeDasharray={C} animate={{ strokeDashoffset: C * (1 - pct) }} transition={{ type: 'spring', stiffness: 60, damping: 18 }} />
        </svg>
        <div className={st.time}>
          {f.start ? (
            <>
              <b className="num">
                {hh}:{String(mm).padStart(2, '0')}
              </b>
              <small className="num">{String(ss).padStart(2, '0')}s</small>
            </>
          ) : (
            <b className="num">{f.goalH}h</b>
          )}
        </div>
      </div>
      <div className={st.side}>
        <div className={st.kicker}>Fasting</div>
        <div className={st.title}>{f.start ? (pct >= 1 ? 'Goal reached' : stage(el)) : 'Not fasting'}</div>
        {f.start ? (
          <p>Started {new Date(f.start).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}, goal {f.goalH}h</p>
        ) : (
          <div className={st.goals}>
            {GOALS.map((g) => (
              <button key={g} type="button" aria-pressed={f.goalH === g} onClick={() => put({ ...f, goalH: g })}>
                {g}h
              </button>
            ))}
          </div>
        )}
        <button
          type="button"
          className={st.btn}
          data-on={f.start ? true : undefined}
          onClick={() => {
            haptic()
            if (!f.start) {
              chime('set')
              return put({ ...f, start: Date.now() })
            }
            if (pct >= 1) celebrate({ icon: 'star', title: `${Math.floor(el)} hour fast`, sub: `That is fast number ${f.done + 1}. Break it with protein.`, small: true })
            put({ ...f, start: null, done: f.done + (pct >= 1 ? 1 : 0) })
          }}
        >
          {f.start ? (pct >= 1 ? 'End fast' : 'End early') : 'Start fast'}
        </button>
      </div>
    </div>
  )
}
