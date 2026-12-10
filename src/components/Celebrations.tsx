import { useCallback, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, motion } from 'motion/react'
import { Droplet, Dumbbell, Flame, Scale, Star, Trophy } from 'lucide-react'
import { chime, haptic, rain, burst, type Moment } from '../lib/reward'
import s from './Celebrations.module.css'

const ICONS = { trophy: Trophy, flame: Flame, scale: Scale, dumbbell: Dumbbell, star: Star, drop: Droplet }

export default function Celebrations() {
  const [m, setM] = useState<Moment | null>(null)
  const cur = useRef<Moment | null>(null)
  const queue = useRef<Moment[]>([])
  const show = useCallback((d: Moment | null) => {
    cur.current = d
    setM(d)
  }, [])
  // closing one shows the next waiting moment
  const close = useCallback(() => {
    const next = queue.current.shift() ?? null
    show(null)
    if (next) setTimeout(() => window.dispatchEvent(new CustomEvent('celebrate', { detail: next })), 350)
  }, [show])
  useEffect(() => {
    const on = (e: Event) => {
      const d = (e as CustomEvent<Moment>).detail
      if (cur.current && !cur.current.small) {
        queue.current.push(d)
        return
      }
      show(d)
      haptic()
      if (d.small) {
        chime('done')
        burst(innerWidth / 2, 90, 30, 0.8)
        setTimeout(() => cur.current === d && close(), 2600)
      } else {
        chime('big')
        rain()
      }
    }
    window.addEventListener('celebrate', on)
    return () => window.removeEventListener('celebrate', on)
  }, [show, close])
  const Icon = ICONS[m?.icon ?? 'trophy']
  return createPortal(
    <AnimatePresence>
      {m?.small && (
        <motion.button key="toast" type="button" className={s.toast} onClick={close} initial={{ y: -80, opacity: 0, scale: 0.9 }} animate={{ y: 0, opacity: 1, scale: 1 }} exit={{ y: -80, opacity: 0 }} transition={{ type: 'spring', stiffness: 420, damping: 26 }}>
          <span className={s.tIcon}>
            <Icon size={18} />
          </span>
          <span>
            <b>{m.title}</b>
            {m.sub && <small>{m.sub}</small>}
          </span>
        </motion.button>
      )}
      {m && !m.small && (
        <motion.div key="big" className={s.wrap} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={close} role="dialog" aria-label={m.title}>
          <motion.div className={s.card} initial={{ scale: 0.6, y: 40, opacity: 0 }} animate={{ scale: 1, y: 0, opacity: 1 }} exit={{ scale: 0.9, opacity: 0 }} transition={{ type: 'spring', stiffness: 260, damping: 18 }} onClick={(e) => e.stopPropagation()}>
            <motion.div className={s.badge} initial={{ rotate: -40, scale: 0 }} animate={{ rotate: 0, scale: 1 }} transition={{ type: 'spring', stiffness: 300, damping: 12, delay: 0.12 }}>
              <span className={s.glow} />
              <Icon size={46} strokeWidth={1.8} />
            </motion.div>
            <motion.h2 initial={{ y: 12, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: 0.25 }}>
              {m.title}
            </motion.h2>
            {m.sub && (
              <motion.p initial={{ y: 12, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: 0.35 }}>
                {m.sub}
              </motion.p>
            )}
            {m.stats && (
              <div className={s.stats}>
                {m.stats.map((x, i) => (
                  <motion.div key={x.label} initial={{ y: 16, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: 0.45 + i * 0.08 }}>
                    <b className="num">{x.value}</b>
                    <span>{x.label}</span>
                  </motion.div>
                ))}
              </div>
            )}
            <button type="button" className={s.btn} onClick={close}>
              Keep going
            </button>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  )
}
