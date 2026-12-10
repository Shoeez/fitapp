import { useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { HeartPulse, Footprints, Moon, Pencil, Smile, Zap } from 'lucide-react'
import { saveDay, useJournal, type Day } from '../../lib/journal'
import { pasteHealth } from '../../lib/health'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../../db/db'
import { haptic } from '../../lib/reward'
import { fmtNumber } from '../../lib/stats'
import { cx, ui } from '../../components/ui'
import st from './Today.module.css'

const SLEEP = [4, 5, 6, 7, 8, 9, 10]
const LEVELS = ['Low', 'Meh', 'Okay', 'Good', 'Great']

// one tap answers for how today feels, they feed the insights on Report
export default function Journal({ date }: { date: string }) {
  const book = useJournal()
  const day: Day = book?.[date] ?? {}
  const [open, setOpen] = useState<boolean | null>(null)
  const [steps, setSteps] = useState('')
  const [healthMsg, setHealthMsg] = useState('')
  // the button shows once the Shortcut has been used from Settings
  const healthSet = useLiveQuery(async () => !!(await db.kv.get('healthAt')), [])
  const filled = day.sleep !== undefined && day.energy !== undefined && day.mood !== undefined
  const show = open ?? !filled
  const put = (p: Partial<Day>) => {
    haptic()
    // stay open until Done once you start answering
    if (open === null) setOpen(true)
    saveDay(date, p)
  }
  if (!book) return null
  return (
    <section className={cx(ui.card, st.journal)}>
      <button type="button" className={st.jHead} onClick={() => setOpen(!show)}>
        <b>How are you today?</b>
        {filled && !show ? (
          <span className={st.jSum}>
            <Moon size={13} /> {day.sleep}h <Zap size={13} /> {LEVELS[day.energy! - 1]} <Smile size={13} /> {LEVELS[day.mood! - 1]}
            {day.steps ? (
              <>
                <Footprints size={13} /> {fmtNumber(day.steps)}
              </>
            ) : null}
            <Pencil size={13} />
          </span>
        ) : (
          <span className={st.jSum}>Takes five seconds</span>
        )}
      </button>
      <AnimatePresence initial={false}>
        {show && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} style={{ overflow: 'hidden' }}>
            <div className={st.jRow}>
              <span className={st.jLabel}>
                <Moon size={15} /> Sleep last night
              </span>
              <div className={st.jOpts}>
                {SLEEP.map((h) => (
                  <button key={h} type="button" className={cx(st.jOpt, day.sleep === h && st.jOn)} onClick={() => put({ sleep: h })}>
                    {h === 10 ? '10+' : h === 4 ? '≤4' : h}
                  </button>
                ))}
              </div>
            </div>
            {(['energy', 'mood'] as const).map((k) => (
              <div key={k} className={st.jRow}>
                <span className={st.jLabel}>
                  {k === 'energy' ? <Zap size={15} /> : <Smile size={15} />} {k === 'energy' ? 'Energy' : 'Mood'}
                </span>
                <div className={st.jOpts}>
                  {LEVELS.map((l, n) => (
                    <button key={l} type="button" className={cx(st.jOpt, st.jWide, day[k] === n + 1 && st.jOn)} onClick={() => put({ [k]: n + 1 })}>
                      {l}
                    </button>
                  ))}
                </div>
              </div>
            ))}
            <form
              className={st.jRow}
              onSubmit={(e) => {
                e.preventDefault()
                const n = Number(steps.replace(/[^\d]/g, ''))
                if (n > 0) put({ steps: n })
                setSteps('')
                ;(document.activeElement as HTMLElement)?.blur()
              }}
            >
              <span className={st.jLabel}>
                <Footprints size={15} /> Steps {day.steps ? <em className={st.jHave}>{fmtNumber(day.steps)} logged</em> : <em className={st.jHave}>from your phone's Health app</em>}
              </span>
              <div className={st.jSteps}>
                <input inputMode="numeric" placeholder="e.g. 8,000" value={steps} onChange={(e) => setSteps(e.target.value)} enterKeyHint="done" aria-label="Steps today" />
                <button type="submit" disabled={!steps}>
                  Save
                </button>
              </div>
              {healthSet && (
                <button
                  type="button"
                  className={st.jHealth}
                  onClick={async () => {
                    haptic()
                    try {
                      const got = await pasteHealth()
                      setHealthMsg(got?.length ? `Got ${got.join(', ')}` : 'Run the FitApp Health shortcut first, then tap this')
                    } catch {
                      setHealthMsg('Allow paste when the phone asks')
                    }
                  }}
                >
                  <HeartPulse size={15} /> Import from Apple Health
                </button>
              )}
              {healthMsg && <p className={st.jHealthMsg}>{healthMsg}</p>}
            </form>
            {filled && (
              <button type="button" className={st.jDone} onClick={() => setOpen(false)}>
                Done
              </button>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  )
}
