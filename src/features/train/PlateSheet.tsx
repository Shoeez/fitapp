import { useEffect, useState } from 'react'
import { motion } from 'motion/react'
import type { SetLog } from '../../db/types'
import { Chips, Sheet, Stepper } from '../../components/ui'
import st from './Plates.module.css'

const PLATES = [45, 35, 25, 10, 5, 2.5]
const COLOR: Record<number, string> = { 45: '#e5484d', 35: '#f5c542', 25: '#3e8ef7', 10: '#34d17a', 5: '#e8e8ea', 2.5: '#8b8b93' }
const BARS = [
  { id: '45', label: 'Bar 45' },
  { id: '35', label: 'Bar 35' },
  { id: '15', label: 'EZ 15' },
]

const r5 = (n: number) => Math.max(0, Math.round(n / 5) * 5)

// light ramp up to the working weight, skipped for light lifts
export const warmupsFor = (w: number): SetLog[] => {
  if (w < 40) return [{ weight: r5(w * 0.5) || null, reps: 10, done: false, warmup: true }]
  const out: SetLog[] = []
  if (w >= 95) out.push({ weight: 45, reps: 10, done: false, warmup: true })
  for (const [f, reps] of [[0.5, 8], [0.7, 5], [0.85, 3]] as const) {
    const x = r5(w * f)
    if (x > (out[out.length - 1]?.weight ?? 0) && x < w) out.push({ weight: x, reps, done: false, warmup: true })
  }
  return out
}

export const platesFor = (total: number, bar: number) => {
  let side = Math.max(0, (total - bar) / 2)
  const out: number[] = []
  for (const p of PLATES)
    while (side >= p - 0.001) {
      out.push(p)
      side -= p
    }
  return { out, left: Math.round(side * 2 * 10) / 10 }
}

export default function PlateSheet({ open, weight, onClose }: { open: boolean; weight: number; onClose: () => void }) {
  const [w, setW] = useState(weight)
  const [bar, setBar] = useState('45')
  useEffect(() => {
    if (open) setW(weight)
  }, [open, weight])
  const { out, left } = platesFor(w, Number(bar))
  return (
    <Sheet open={open} onClose={onClose} title="Plate math">
      <div className={st.stepRow}>
        <span>Total weight</span>
        <Stepper value={w} min={Number(bar)} max={1000} step={5} onChange={setW} format={(v) => `${v} lbs`} />
      </div>
      <Chips items={BARS} value={bar} onChange={setBar} />
      <div className={st.barWrap} aria-label={`Each side: ${out.join(', ') || 'no plates'}`}>
        <div className={st.sleeve} />
        <div className={st.collar} />
        {out.map((p, i) => (
          <motion.div
            key={`${w}-${bar}-${i}`}
            className={st.plate}
            style={{ background: COLOR[p], height: 40 + (p / 45) * 110, color: p === 5 ? '#111' : '#fff' }}
            initial={{ x: 60, opacity: 0 }}
            animate={{ x: 0, opacity: 1 }}
            transition={{ type: 'spring', stiffness: 420, damping: 26, delay: i * 0.05 }}
          >
            {p}
          </motion.div>
        ))}
      </div>
      <p className={st.note}>
        {out.length ? `Each side: ${out.join(' + ')}` : 'Just the bar.'}
        {left > 0 ? ` (${left} lbs can't be made with standard plates)` : ''}
      </p>
    </Sheet>
  )
}
