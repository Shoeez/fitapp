import { useCallback, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, motion } from 'motion/react'
import { Droplet, Dumbbell, Flame, Scale, Star, Trophy } from 'lucide-react'
import { chime, haptic, rain, burst, ringSound, ticks, type Moment } from '../lib/reward'
import s from './Celebrations.module.css'

const cx = (...c: string[]) => c.join(' ')

const ICONS = { trophy: Trophy, flame: Flame, scale: Scale, dumbbell: Dumbbell, star: Star, drop: Droplet }

const DRAW = 900
const START = 0.45
const R = 54

// the ring draws itself with a glowing tip, fills green, the check draws and rays burst out
function Check({ m, close }: { m: Moment; close: () => void }) {
  const d0 = START
  const d1 = d0 + DRAW / 1000
  const ease = [0.65, 0, 0.35, 1] as const
  return (
    <motion.div className={cx(s.wrap, s.dark)} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.25 }} onClick={close} role="dialog" aria-label={m.title}>
      <div className={s.checkWrap} onClick={(e) => e.stopPropagation()}>
        <div className={s.ringBox}>
          <motion.span className={s.halo} initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: [0.6, 2], opacity: [0, 0.6, 0] }} transition={{ duration: 0.9, delay: d1 }} />
          <motion.svg className={s.ring} viewBox="0 0 140 140" animate={{ scale: [1, 1, 1.12, 0.97, 1] }} transition={{ duration: 0.6, delay: d1 - 0.05, times: [0, 0.01, 0.4, 0.75, 1] }}>
            <motion.circle cx="70" cy="70" r={R} className={s.track} initial={{ opacity: 0, scale: 0.85 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 0.35, delay: 0.1 }} style={{ transformOrigin: '70px 70px', transformBox: 'view-box' }} />
            {[0, 45, 90, 135, 180, 225, 270, 315].map((a) => (
              <motion.line
                key={a}
                x1="70"
                y1="6"
                x2="70"
                y2="-4"
                className={s.ray}
                style={{ rotate: a, transformOrigin: '70px 70px', transformBox: 'view-box' }}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: [0, 1, 0], y: [8, -6, -14] }}
                transition={{ duration: 0.55, delay: d1 + 0.12, ease: 'easeOut' }}
              />
            ))}
            <motion.circle cx="70" cy="70" className={s.fill} initial={{ r: 0, opacity: 0 }} animate={{ r: R, opacity: 1 }} transition={{ type: 'spring', stiffness: 380, damping: 22, delay: d1 }} />
            <motion.circle
              cx="70"
              cy="70"
              r={R}
              className={s.stroke}
              initial={{ pathLength: 0, stroke: '#ffffff' }}
              animate={{ pathLength: 1, stroke: ['#ffffff', '#ffffff', '#34d17a'] }}
              transition={{ pathLength: { duration: DRAW / 1000, delay: d0, ease }, stroke: { duration: DRAW / 1000 + 0.2, delay: d0, times: [0, 0.85, 1] } }}
              style={{ rotate: -90, transformOrigin: '70px 70px', transformBox: 'view-box' }}
            />
            <motion.g initial={{ rotate: 0, opacity: 0 }} animate={{ rotate: 360, opacity: [0, 1, 1, 0] }} transition={{ rotate: { duration: DRAW / 1000, delay: d0, ease }, opacity: { duration: DRAW / 1000 + 0.1, delay: d0, times: [0, 0.05, 0.9, 1] } }} style={{ transformOrigin: '70px 70px', transformBox: 'view-box' }}>
              <circle cx="70" cy={70 - R} r="9" className={s.tipGlow} />
              <circle cx="70" cy={70 - R} r="4.5" fill="#fff" />
            </motion.g>
            <motion.path d="M47 72 L63 87 L94 55" className={s.tick} initial={{ pathLength: 0, opacity: 0 }} animate={{ pathLength: 1, opacity: 1 }} transition={{ pathLength: { duration: 0.34, delay: d1 + 0.1, ease: [0.3, 0, 0.2, 1] }, opacity: { duration: 0.01, delay: d1 + 0.1 } }} />
          </motion.svg>
        </div>
        <motion.h2 initial={{ y: 14, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: d1 + 0.3 }}>
          {m.title}
        </motion.h2>
        {m.sub && (
          <motion.p initial={{ y: 14, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: d1 + 0.4 }}>
            {m.sub}
          </motion.p>
        )}
        {m.stats && (
          <div className={s.stats}>
            {m.stats.map((x, i) => (
              <motion.div key={x.label} initial={{ y: 18, opacity: 0, scale: 0.9 }} animate={{ y: 0, opacity: 1, scale: 1 }} transition={{ delay: d1 + 0.5 + i * 0.09, type: 'spring', stiffness: 400, damping: 24 }}>
                <b className="num">{x.value}</b>
                <span>{x.label}</span>
              </motion.div>
            ))}
          </div>
        )}
        <motion.button type="button" className={s.btn} onClick={close} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: d1 + 0.8 }}>
          Done
        </motion.button>
      </div>
    </motion.div>
  )
}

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
    cur.current?.onClose?.()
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
      if (d.check) {
        // taps speed up as the ring closes, then a double knock on the check
        const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches
        const draw = reduce ? 0 : DRAW
        const t0 = START * 1000
        // speeds up as the ring closes. iOS 26.5 may drop the delayed ones
        const run = [0, 0.3, 0.5, 0.64, 0.75, 0.84, 0.91, 0.96, 1].map((f) => t0 + Math.round(f * draw))
        ticks(reduce ? [90] : [...run, t0 + draw + 90, t0 + draw + 180])
        ringSound(t0 + draw)
        if (!reduce) setTimeout(() => rain(140), t0 + draw + 200)
        return
      }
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
      {m?.check && <Check key="check" m={m} close={close} />}
      {m && !m.small && !m.check && (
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
