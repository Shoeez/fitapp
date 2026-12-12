import { useEffect, useMemo, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { ChevronRight, Footprints, HeartPulse, Moon, Pencil, Smile, Zap } from 'lucide-react'
import { saveDay, useJournal, type Day } from '../../lib/journal'
import { pasteHealth, syncHealth, syncMessage } from '../../lib/health'
import { PUSH_URL } from '../../lib/push-config'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../../db/db'
import { haptic } from '../../lib/reward'
import { fmtNumber } from '../../lib/stats'
import { addDays, dayKey } from '../../lib/date'
import { cx, ui } from '../../components/ui'
import st from './Journal.module.css'

const ENERGY = ['Drained', 'Low', 'Okay', 'Good', 'Charged']
const MOOD = ['Rough', 'Meh', 'Okay', 'Good', 'Great']
const MOOD_HUE = [215, 235, 40, 95, 140]
type Step = 'sleep' | 'energy' | 'mood' | 'steps' | 'done'
const STEPS: Step[] = ['sleep', 'energy', 'mood', 'steps']

const sleepNote = (h: number) => (h < 6 ? 'Short night. Cravings run higher today, so lead with protein' : h < 7 ? 'A little short. Keep caffeine before 2pm' : h <= 9 ? 'Well rested' : 'A long one, nice')

function Battery({ n, on }: { n: number; on: boolean }) {
  return (
    <svg viewBox="0 0 40 22" className={st.batt} data-on={on || undefined} aria-hidden>
      <rect x="1" y="1" width="34" height="20" rx="5" className={st.battShell} />
      <rect x="36" y="7" width="3" height="8" rx="1.5" className={st.battTip} />
      {Array.from({ length: 5 }, (_, i) => (
        <motion.rect key={i} x={4 + i * 6.2} y="4" width="5" height="14" rx="1.6" className={st.battBar} animate={{ opacity: i < n ? 1 : 0.12 }} transition={{ delay: on ? i * 0.05 : 0 }} />
      ))}
    </svg>
  )
}

// the mouth bends from a frown to a grin
function Face({ v }: { v: number }) {
  const bend = (v - 3) * 9
  const hue = MOOD_HUE[v - 1]
  return (
    <motion.svg viewBox="0 0 100 100" className={st.face} animate={{ '--h': hue } as never} style={{ '--h': hue } as never} aria-hidden>
      <motion.circle cx="50" cy="50" r="44" animate={{ fill: `hsla(${hue}, 70%, 55%, 0.16)`, stroke: `hsl(${hue}, 75%, 62%)` }} strokeWidth="3" />
      <motion.ellipse cx="36" cy="40" rx="4" animate={{ ry: v === 1 ? 3 : 5, fill: `hsl(${hue}, 80%, 72%)` }} />
      <motion.ellipse cx="64" cy="40" rx="4" animate={{ ry: v === 1 ? 3 : 5, fill: `hsl(${hue}, 80%, 72%)` }} />
      <motion.path animate={{ d: `M30 64 Q50 ${64 + bend} 70 64`, stroke: `hsl(${hue}, 80%, 72%)` }} transition={{ type: 'spring', stiffness: 300, damping: 18 }} fill="none" strokeWidth="5" strokeLinecap="round" />
    </motion.svg>
  )
}

// a few quick taps each morning, they feed the insights on Report
export default function Journal({ date }: { date: string }) {
  const book = useJournal()
  const day: Day = book?.[date] ?? {}
  const filled = day.sleep !== undefined && day.energy !== undefined && day.mood !== undefined
  const [step, setStep] = useState<Step | null>(null)
  const [dir, setDir] = useState(1)
  const [sleep, setSleep] = useState(7)
  const [steps, setSteps] = useState('')
  const [healthMsg, setHealthMsg] = useState('')
  const [hoverMood, setHoverMood] = useState<number | null>(null)
  const healthSet = useLiveQuery(async () => !!(await db.kv.get('healthAt')), [])

  // usual sleep over the last two weeks, to compare against
  const usual = useMemo(() => {
    if (!book) return null
    const xs = Array.from({ length: 14 }, (_, i) => book[dayKey(addDays(new Date(), -i - 1))]?.sleep).filter((x): x is number => typeof x === 'number')
    return xs.length >= 3 ? xs.reduce((a, b) => a + b, 0) / xs.length : null
  }, [book])

  useEffect(() => {
    if (day.sleep !== undefined) setSleep(day.sleep)
    else if (usual) setSleep(Math.round(usual * 2) / 2)
  }, [day.sleep, usual])

  if (!book) return null
  const cur: Step = step ?? (filled ? 'done' : (STEPS.find((s) => (s === 'steps' ? false : day[s as 'sleep' | 'energy' | 'mood'] === undefined)) ?? 'steps'))
  const go = (s: Step) => {
    setDir(STEPS.indexOf(s) >= STEPS.indexOf(cur) || s === 'done' ? 1 : -1)
    setStep(s)
  }
  const put = (p: Partial<Day>, next?: Step) => {
    haptic()
    saveDay(date, p)
    if (next) setTimeout(() => go(next), 380)
  }
  const idx = STEPS.indexOf(cur)

  const tip = (() => {
    if (!filled) return ''
    if (day.sleep! < 6) return 'Short sleep pushes hunger up. Protein at breakfast and an earlier night'
    if (day.energy! <= 2) return 'Low energy day. Keep the workout, drop a set if you need to'
    if (day.mood! <= 2) return 'Rough day. A walk outside helps more than it sounds'
    if (day.energy! >= 4 && day.mood! >= 4) return 'Good day to push your lifts a little'
    return 'Logged. Your sleep and mood trends live on Report'
  })()

  return (
    <section className={cx(ui.card, st.card)}>
      <div className={st.head}>
        <b>{cur === 'done' ? 'Today' : 'How are you today?'}</b>
        {cur !== 'done' ? (
          <div className={st.dots}>
            {STEPS.map((s, i) => (
              <button key={s} type="button" aria-label={s} className={st.dot} data-on={i <= idx || undefined} onClick={() => go(s)} />
            ))}
          </div>
        ) : (
          <button type="button" className={st.edit} onClick={() => go('sleep')} aria-label="Edit check in">
            <Pencil size={14} />
          </button>
        )}
      </div>

      <div className={st.stage}>
        <AnimatePresence mode="popLayout" initial={false} custom={dir}>
          <motion.div
            key={cur}
            custom={dir}
            className={st.pane}
            initial={{ opacity: 0, x: dir * 40, filter: 'blur(4px)' }}
            animate={{ opacity: 1, x: 0, filter: 'blur(0px)' }}
            exit={{ opacity: 0, x: dir * -40, filter: 'blur(4px)' }}
            transition={{ type: 'spring', stiffness: 380, damping: 34 }}
          >
            {cur === 'sleep' && (
              <>
                <div className={st.q}>
                  <Moon size={15} /> Sleep last night
                </div>
                <div className={st.big}>
                  <span className="num">{sleep % 1 ? sleep.toFixed(1) : sleep}</span>
                  <small>{sleep >= 10 ? 'h+' : 'h'}</small>
                  {usual && <em className={st.vs}>{sleep - usual >= 0.5 ? `${(sleep - usual).toFixed(1)} over usual` : usual - sleep >= 0.5 ? `${(usual - sleep).toFixed(1)} under usual` : 'about usual'}</em>}
                </div>
                <input
                  type="range"
                  min={3}
                  max={10}
                  step={0.5}
                  value={sleep}
                  className={st.range}
                  style={{ '--p': `${((sleep - 3) / 7) * 100}%` } as never}
                  onChange={(e) => {
                    const v = Number(e.target.value)
                    if (v !== sleep) haptic(10)
                    setSleep(v)
                  }}
                  aria-label="Hours of sleep"
                />
                <div className={st.note}>{sleepNote(sleep)}</div>
                <button type="button" className={st.next} onClick={() => put({ sleep }, 'energy')}>
                  Next <ChevronRight size={16} />
                </button>
              </>
            )}

            {cur === 'energy' && (
              <>
                <div className={st.q}>
                  <Zap size={15} /> Energy right now
                </div>
                <div className={st.picks}>
                  {ENERGY.map((l, n) => (
                    <motion.button key={l} type="button" whileTap={{ scale: 0.9 }} className={st.pick} data-on={day.energy === n + 1 || undefined} onClick={() => put({ energy: n + 1 }, 'mood')}>
                      <Battery n={n + 1} on={day.energy === n + 1} />
                      <span>{l}</span>
                    </motion.button>
                  ))}
                </div>
              </>
            )}

            {cur === 'mood' && (
              <>
                <div className={st.q}>
                  <Smile size={15} /> Mood
                </div>
                <div className={st.moodRow}>
                  <Face v={hoverMood ?? day.mood ?? 3} />
                  <div className={st.moodPicks}>
                    {MOOD.map((l, n) => (
                      <motion.button
                        key={l}
                        type="button"
                        whileTap={{ scale: 0.9 }}
                        className={st.moodPick}
                        data-on={day.mood === n + 1 || undefined}
                        style={{ '--h': MOOD_HUE[n] } as never}
                        onPointerEnter={() => setHoverMood(n + 1)}
                        onPointerLeave={() => setHoverMood(null)}
                        onClick={() => put({ mood: n + 1 }, 'steps')}
                      >
                        {l}
                      </motion.button>
                    ))}
                  </div>
                </div>
              </>
            )}

            {cur === 'steps' && (
              <>
                <div className={st.q}>
                  <Footprints size={15} /> Steps {day.steps ? <em className={st.have}>{fmtNumber(day.steps)} so far</em> : null}
                </div>
                {healthSet && (
                  <button
                    type="button"
                    className={st.health}
                    onClick={async () => {
                      haptic()
                      if (PUSH_URL) return setHealthMsg(syncMessage(await syncHealth()))
                      try {
                        const got = await pasteHealth()
                        setHealthMsg(got?.length ? `Got ${got.join(', ')}` : 'Run the FitApp Health shortcut first, then tap this')
                      } catch {
                        setHealthMsg('Allow paste when the phone asks')
                      }
                    }}
                  >
                    <HeartPulse size={16} /> Import from Apple Health
                  </button>
                )}
                {healthMsg && <p className={st.healthMsg}>{healthMsg}</p>}
                <form
                  className={st.stepsRow}
                  onSubmit={(e) => {
                    e.preventDefault()
                    const n = Number(steps.replace(/[^\d]/g, ''))
                    if (n > 0) put({ steps: n })
                    setSteps('')
                    ;(document.activeElement as HTMLElement)?.blur()
                    go('done')
                  }}
                >
                  <input inputMode="numeric" placeholder={healthSet ? 'Or type them' : 'Steps from your Health app'} value={steps} onChange={(e) => setSteps(e.target.value)} enterKeyHint="done" aria-label="Steps today" />
                  <button type="submit" className={st.next}>
                    {steps ? 'Save' : 'Skip'}
                  </button>
                </form>
              </>
            )}

            {cur === 'done' && (
              <>
                <div className={st.tiles}>
                  <button type="button" className={st.tile} onClick={() => go('sleep')}>
                    <Moon size={14} />
                    <b className="num">{day.sleep}h</b>
                    <span>Sleep</span>
                  </button>
                  <button type="button" className={st.tile} onClick={() => go('energy')}>
                    <Battery n={day.energy ?? 0} on />
                    <b>{ENERGY[(day.energy ?? 3) - 1]}</b>
                    <span>Energy</span>
                  </button>
                  <button type="button" className={st.tile} onClick={() => go('mood')} style={{ '--h': MOOD_HUE[(day.mood ?? 3) - 1] } as never}>
                    <span className={st.miniFace}>
                      <Face v={day.mood ?? 3} />
                    </span>
                    <b>{MOOD[(day.mood ?? 3) - 1]}</b>
                    <span>Mood</span>
                  </button>
                  <button type="button" className={st.tile} onClick={() => go('steps')}>
                    <Footprints size={14} />
                    <b className="num">{day.steps ? fmtNumber(day.steps) : '—'}</b>
                    <span>Steps</span>
                  </button>
                </div>
                {tip && <p className={st.tip}>{tip}</p>}
              </>
            )}
          </motion.div>
        </AnimatePresence>
      </div>
    </section>
  )
}
