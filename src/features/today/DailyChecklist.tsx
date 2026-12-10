import { useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { motion } from 'motion/react'
import { Check } from 'lucide-react'
import { dayKey } from '../../lib/date'
import { celebrate } from '../../lib/reward'
import { cx, ui } from '../../components/ui'
import st from './Today.module.css'

type Props = { weighed: boolean; meals: number; protein: number; proteinGoal: number; water: number; waterGoal: number; workoutDay: boolean; workedOut: boolean }

// ticks itself off from what you log, nothing to tap to check
export default function DailyChecklist(p: Props) {
  const nav = useNavigate()
  const items = [
    { k: 'weigh', label: 'Weigh in', sub: 'Right after waking', done: p.weighed, to: '/progress' },
    { k: 'meals', label: 'Log your meals', sub: `${Math.min(p.meals, 3)} of 3 logged`, done: p.meals >= 3, to: '/food' },
    { k: 'protein', label: 'Hit your protein', sub: `${Math.round(p.protein)} of ${p.proteinGoal} g`, done: p.protein >= p.proteinGoal * 0.95, to: '/food' },
    { k: 'water', label: 'Drink your water', sub: `${(p.water / 1000).toFixed(1)} of ${(p.waterGoal / 1000).toFixed(1)} L`, done: p.water >= p.waterGoal, to: '/food' },
    ...(p.workoutDay || p.workedOut ? [{ k: 'lift', label: 'Do your workout', sub: p.workedOut ? 'Done' : 'Scheduled today', done: p.workedOut, to: '/train' }] : []),
  ]
  const n = items.filter((i) => i.done).length
  const all = n === items.length
  useEffect(() => {
    const k = dayKey()
    if (all && localStorage.getItem('perfectDay') !== k) {
      localStorage.setItem('perfectDay', k)
      celebrate({ small: true, icon: 'star', title: 'Perfect day', sub: 'Everything on your list is done' })
    }
  }, [all])
  const R = 15
  const C = 2 * Math.PI * R
  return (
    <section className={cx(ui.card, st.todo)}>
      <div className={st.todoHead}>
        <svg width="38" height="38" viewBox="0 0 38 38" aria-hidden>
          <circle cx="19" cy="19" r={R} fill="none" stroke="rgba(255,255,255,0.1)" strokeWidth="4" />
          <motion.circle cx="19" cy="19" r={R} fill="none" stroke={all ? '#34d17a' : 'var(--accent)'} strokeWidth="4" strokeLinecap="round" strokeDasharray={C} initial={false} animate={{ strokeDashoffset: C * (1 - n / items.length) }} transition={{ type: 'spring', stiffness: 80, damping: 18 }} style={{ rotate: -90, transformOrigin: '19px 19px' }} />
        </svg>
        <div>
          <b>Today's list</b>
          <span>{all ? 'All done. Nice work.' : `${n} of ${items.length} done`}</span>
        </div>
      </div>
      {items.map((i) => (
        <button key={i.k} type="button" className={st.todoRow} data-done={i.done || undefined} onClick={() => !i.done && nav(i.to)}>
          <motion.span className={st.todoBox} initial={false} animate={{ scale: i.done ? [1, 1.25, 1] : 1 }} transition={{ duration: 0.35 }}>
            {i.done && <Check size={14} strokeWidth={3.2} />}
          </motion.span>
          <span className={st.todoText}>
            <b>{i.label}</b>
            <small>{i.sub}</small>
          </span>
        </button>
      ))}
    </section>
  )
}
