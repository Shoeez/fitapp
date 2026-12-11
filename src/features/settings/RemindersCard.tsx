import { useEffect, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { Bell, CalendarPlus, Send, Share } from 'lucide-react'
import { Button, ui, cx } from '../../components/ui'
import { DEFAULT_REMINDERS, disableReminders, enableReminders, loadReminders, localTest, needsInstall, pushSupported, serverReady, serverTest, type Reminders } from '../../lib/push'
import { db } from '../../db/db'
import { openIcs, reminderEvents, shareIcs } from '../../lib/ics'
import st from './Reminders.module.css'

const DAYS = ['S', 'M', 'T', 'W', 'T', 'F', 'S']

function Toggle({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button type="button" role="switch" aria-checked={on} aria-label={label} className={cx(st.toggle, on && st.toggleOn)} onClick={() => onChange(!on)}>
      <motion.span className={st.knob} layout transition={{ type: 'spring', stiffness: 600, damping: 30 }} />
    </button>
  )
}

export default function RemindersCard({ waterGoalMl, flash }: { waterGoalMl: number; flash: (m: string) => void }) {
  const [rem, setRem] = useState<Reminders>(DEFAULT_REMINDERS)
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    loadReminders().then(setRem)
  }, [])

  // every edit is saved, and resent to the server when reminders are on
  const update = async (patch: Partial<Reminders>) => {
    const next = { ...rem, ...patch }
    setRem(next)
    await db.kv.put({ key: 'reminders', value: next })
    if (next.on && serverReady()) enableReminders(next, waterGoalMl).catch(() => {})
  }

  const setOn = async (on: boolean) => {
    setBusy(true)
    try {
      if (on) {
        const where = await enableReminders(rem, waterGoalMl)
        setRem({ ...rem, on: true })
        flash(where === 'server' ? 'Reminders on' : 'Notifications allowed')
      } else {
        await disableReminders()
        setRem({ ...rem, on: false })
        flash('Reminders off')
      }
    } catch (e) {
      flash((e as Error).message)
    }
    setBusy(false)
  }

  const timeRow = (key: 'breakfast' | 'lunch' | 'snack' | 'dinner' | 'weigh', label: string, sub: string) => {
    const v = rem[key]
    return (
      <div className={st.row} key={key}>
        <div className={st.rowText}>
          <div className={ui.rowTitle}>{label}</div>
          <div className={ui.rowSub}>{sub}</div>
        </div>
        {v && <input type="time" className={st.time} value={v} onChange={(e) => update({ [key]: e.target.value } as Partial<Reminders>)} aria-label={`${label} time`} />}
        <Toggle on={!!v} label={label} onChange={(x) => update({ [key]: x ? DEFAULT_REMINDERS[key] : null } as Partial<Reminders>)} />
      </div>
    )
  }

  if (!pushSupported() && !needsInstall()) {
    return (
      <div className={ui.card}>
        <p className={ui.muted}>This browser can’t show notifications.</p>
      </div>
    )
  }

  return (
    <div className={cx(ui.card, st.card)}>
      <div className={st.head}>
        <span className={st.bell}>
          <Bell size={18} />
        </span>
        <div className={st.rowText}>
          <div className={ui.rowTitle}>Reminders</div>
          <div className={ui.rowSub}>{rem.on && serverReady() ? 'Skipped when you’ve already logged it' : 'Meals, water, weigh ins and workouts'}</div>
        </div>
        <Toggle on={rem.on} label="Reminders" onChange={(v) => !busy && setOn(v)} />
      </div>

      {needsInstall() && <p className={st.warn}>On iPhone, notifications only work after you add FitApp to your Home Screen: tap Share, then Add to Home Screen, then open it from there.</p>}

      <AnimatePresence initial={false}>
        {rem.on && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ type: 'spring', stiffness: 260, damping: 30 }} style={{ overflow: 'hidden' }}>
            <div className={st.rows}>
              {timeRow('breakfast', 'Breakfast', 'If nothing is logged')}
              {timeRow('lunch', 'Lunch', 'If lunch isn’t logged')}
              {timeRow('snack', 'Eat something', 'If you’ve barely eaten by then')}
              {timeRow('dinner', 'Dinner', 'Log before you eat')}
              {timeRow('weigh', 'Weigh in', 'If you haven’t yet')}
              <div className={st.row}>
                <div className={st.rowText}>
                  <div className={ui.rowTitle}>Water</div>
                  <div className={ui.rowSub}>{rem.water ? `Every ${rem.water.every} h when you’re behind` : 'Off'}</div>
                </div>
                {rem.water && (
                  <select className={st.time} value={rem.water.every} onChange={(e) => update({ water: { ...rem.water!, every: Number(e.target.value) } })} aria-label="Water interval">
                    {[1, 2, 3].map((h) => (
                      <option key={h} value={h}>
                        {h} h
                      </option>
                    ))}
                  </select>
                )}
                <Toggle on={!!rem.water} label="Water" onChange={(x) => update({ water: x ? DEFAULT_REMINDERS.water : null })} />
              </div>
              <div className={st.row}>
                <div className={st.rowText}>
                  <div className={ui.rowTitle}>Workout</div>
                  <div className={ui.rowSub}>On the days you pick</div>
                </div>
                {rem.workout && <input type="time" className={st.time} value={rem.workout.time} onChange={(e) => update({ workout: { ...rem.workout!, time: e.target.value } })} aria-label="Workout time" />}
                <Toggle on={!!rem.workout} label="Workout" onChange={(x) => update({ workout: x ? DEFAULT_REMINDERS.workout : null })} />
              </div>
              {rem.workout && (
                <div className={st.days}>
                  {DAYS.map((d, i) => {
                    const on = rem.workout!.days.includes(i)
                    return (
                      <motion.button
                        key={i}
                        type="button"
                        whileTap={{ scale: 0.88 }}
                        className={cx(st.day, on && st.dayOn)}
                        aria-pressed={on}
                        onClick={() => update({ workout: { ...rem.workout!, days: on ? rem.workout!.days.filter((x) => x !== i) : [...rem.workout!.days, i].sort() } })}
                      >
                        {d}
                      </motion.button>
                    )
                  })}
                </div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {!serverReady() && (
        <div className={st.cal}>
          <div className={st.calHead}>
            <CalendarPlus size={18} />
            <div>
              <div className={ui.rowTitle}>Ring on iPhone and Apple Watch</div>
              <div className={ui.rowSub}>
                {reminderEvents(rem).length} alerts a day go into Apple Calendar. They work with the app closed, no server needed.
              </div>
            </div>
          </div>
          <div className={st.calBtns}>
            <Button block onClick={() => openIcs(rem)}>
              <CalendarPlus size={16} /> Add to Calendar
            </Button>
            <Button
              variant="secondary"
              onClick={() => shareIcs(rem).catch(() => {})}
              aria-label="Save the calendar file"
            >
              <Share size={16} />
            </Button>
          </div>
          <p className={st.calNote}>Tap Add All when Calendar opens. If nothing opens, use the share button, save to Files and tap the file there. Changed a time later? Delete the old FitApp events first (tap one, Delete Event, Delete All Future Events), then add again.</p>
        </div>
      )}

      <div className={st.tests}>
        <Button
          variant="secondary"
          block
          onClick={async () => {
            try {
              await localTest()
            } catch (e) {
              flash((e as Error).message)
            }
          }}
        >
          <Bell size={16} /> Test on this phone
        </Button>
        {serverReady() && rem.on && (
          <Button
            variant="secondary"
            block
            onClick={async () => {
              try {
                await serverTest()
                flash('Sent. It should arrive in a few seconds')
              } catch (e) {
                flash((e as Error).message)
              }
            }}
          >
            <Send size={16} /> Test from the server
          </Button>
        )}
      </div>
    </div>
  )
}
