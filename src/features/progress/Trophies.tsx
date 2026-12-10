import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { AnimatePresence, motion } from 'motion/react'
import { Droplet, Dumbbell, Flame, Lock, Scale, Star, Trophy } from 'lucide-react'
import { db } from '../../db/db'
import { addDays, dayKey } from '../../lib/date'
import { streakOf } from '../../lib/streak'
import { nextTrophies, trophyOf } from '../../lib/milestones'
import { haptic } from '../../lib/reward'
import { Section } from '../../components/ui'
import st from './Trophies.module.css'

const ICONS = { trophy: Trophy, flame: Flame, scale: Scale, dumbbell: Dumbbell, star: Star, drop: Droplet }

// metal by how far up its ladder a trophy sits
const tier = (id: string) => {
  const n = Number(id.split('-')[1])
  if (id === 'goal' || id === 'half-way') return 'gold'
  if (id.startsWith('streak')) return n >= 60 ? 'gold' : n >= 14 ? 'silver' : 'bronze'
  if (id.startsWith('workouts')) return n >= 50 ? 'gold' : n >= 10 ? 'silver' : 'bronze'
  if (id.startsWith('lost')) return n >= 20 ? 'gold' : n >= 10 ? 'silver' : 'bronze'
  return 'bronze'
}

export default function Trophies({ lost }: { lost: number }) {
  const [open, setOpen] = useState<string | null>(null)
  const d = useLiveQuery(async () => {
    const ids = ((await db.kv.get('milestones'))?.value as string[] | undefined) ?? []
    const days = new Set((await db.food.where('date').aboveOrEqual(dayKey(addDays(new Date(), -400))).toArray()).map((f) => f.date))
    const workouts = await db.sessions.where('status').equals('done').count()
    return { ids, streak: streakOf(days).n, workouts }
  }, [])
  if (!d) return null
  const have = new Set(d.ids)
  const earned = d.ids
    .map((id) => ({ id, t: trophyOf(id) }))
    .filter((x): x is { id: string; t: NonNullable<ReturnType<typeof trophyOf>> } => !!x.t)
    .sort((a, b) => b.t.order - a.t.order)
  const next = nextTrophies(have).map((id) => ({ id, t: trophyOf(id)! }))
  // how close each locked one is
  const progress = (id: string): [number, number] => {
    const n = Number(id.split('-')[1])
    if (id.startsWith('streak')) return [d.streak, n]
    if (id.startsWith('workouts')) return [d.workouts, n]
    if (id.startsWith('lost')) return [Math.max(0, Math.floor(lost)), n]
    return [0, 1]
  }
  const all = [...earned.map((x) => ({ ...x, on: true })), ...next.map((x) => ({ ...x, on: false }))]
  const sel = all.find((x) => x.id === open)
  return (
    <Section title="Trophies" link={<span className={st.count}>{earned.length} earned</span>}>
      <div className={st.shelf}>
        {all.map(({ id, t, on }, i) => {
          const I = ICONS[t.icon ?? 'trophy']
          const [have, need] = progress(id)
          const pct = on ? 1 : Math.min(1, have / need)
          return (
            <motion.button
              key={id}
              type="button"
              className={st.medal}
              data-tier={on ? tier(id) : undefined}
              data-locked={!on || undefined}
              data-sel={open === id || undefined}
              initial={{ opacity: 0, scale: 0.7 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ type: 'spring', stiffness: 380, damping: 22, delay: Math.min(i, 8) * 0.04 }}
              whileTap={{ scale: 0.9 }}
              onClick={() => {
                haptic()
                setOpen(open === id ? null : id)
              }}
            >
              <span className={st.disc}>
                {!on && (
                  <svg viewBox="0 0 64 64" className={st.ring} aria-hidden>
                    <circle cx="32" cy="32" r="30" />
                    <circle cx="32" cy="32" r="30" strokeDasharray={`${pct * 188.5} 188.5`} data-fill />
                  </svg>
                )}
                <I size={22} strokeWidth={2.2} />
                {!on && (
                  <span className={st.lock}>
                    <Lock size={9} strokeWidth={3} />
                  </span>
                )}
              </span>
              <b>{t.title}</b>
            </motion.button>
          )
        })}
      </div>
      <AnimatePresence>
        {sel && (
          <motion.div className={st.info} initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }}>
            <div>
              <b>{sel.t.title}</b>
              <span>
                {sel.on
                  ? 'Earned. Nice work.'
                  : (() => {
                      const [h, n] = progress(sel.id)
                      const unit = sel.id.startsWith('streak') ? 'days' : sel.id.startsWith('lost') ? 'lbs' : 'workouts'
                      return `${h} of ${n} ${unit}. ${Math.max(0, n - h)} to go.`
                    })()}
              </span>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </Section>
  )
}
