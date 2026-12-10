import { useEffect, useRef, useState } from 'react'
import { motion } from 'motion/react'
import { Check } from 'lucide-react'
import { burst, chime, haptic } from '../../lib/reward'
import st from './Onboarding.module.css'

const HOLD = 1600
const R = 62
const C = 2 * Math.PI * R

// press and hold to promise yourself, the ring fills while you hold
export default function Commit({ name, lines, onDone }: { name: string; lines: string[]; onDone: () => void }) {
  const [p, setP] = useState(0)
  const [done, setDone] = useState(false)
  const raf = useRef(0)
  const start = useRef(0)
  const lastTick = useRef(0)
  const btn = useRef<HTMLButtonElement>(null)

  const stop = () => {
    cancelAnimationFrame(raf.current)
    if (done) return
    // let go early and it drains back
    const from = performance.now()
    const v0 = p
    const back = () => {
      const v = Math.max(0, v0 - (performance.now() - from) / 300)
      setP(v)
      if (v > 0) raf.current = requestAnimationFrame(back)
    }
    raf.current = requestAnimationFrame(back)
  }

  const begin = () => {
    if (done) return
    haptic()
    cancelAnimationFrame(raf.current)
    start.current = performance.now() - p * HOLD
    lastTick.current = 0
    const run = () => {
      const v = Math.min(1, (performance.now() - start.current) / HOLD)
      setP(v)
      // a tap each quarter, iOS may only let the first one through
      const q = Math.floor(v * 4)
      if (q > lastTick.current) {
        lastTick.current = q
        haptic()
      }
      if (v >= 1) {
        setDone(true)
        chime('big')
        const r = btn.current?.getBoundingClientRect()
        if (r) burst(r.left + r.width / 2, r.top + r.height / 2, 60, 1.1)
        setTimeout(onDone, 1100)
        return
      }
      raf.current = requestAnimationFrame(run)
    }
    raf.current = requestAnimationFrame(run)
  }

  useEffect(() => () => cancelAnimationFrame(raf.current), [])

  return (
    <div className={st.commit}>
      <h1 className={st.commitTitle}>Make it a promise, {name}</h1>
      <p className={st.commitSub}>Small things, most days. That is the whole plan.</p>
      <ul className={st.commitList}>
        {lines.map((l, k) => (
          <motion.li key={l} initial={{ opacity: 0, x: -12 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.15 + k * 0.12 }}>
            <span className={st.commitDot} data-on={p > (k + 0.5) / lines.length || done || undefined}>
              <Check size={13} strokeWidth={3.2} />
            </span>
            {l}
          </motion.li>
        ))}
      </ul>
      <div className={st.holdWrap}>
        <button
          ref={btn}
          type="button"
          className={st.hold}
          data-done={done || undefined}
          onPointerDown={begin}
          onPointerUp={stop}
          onPointerLeave={stop}
          onPointerCancel={stop}
          onContextMenu={(e) => e.preventDefault()}
          aria-label="Press and hold to commit"
        >
          <svg viewBox="0 0 140 140" className={st.holdRing} aria-hidden>
            <circle cx="70" cy="70" r={R} className={st.holdTrack} />
            <circle cx="70" cy="70" r={R} className={st.holdFill} strokeDasharray={C} strokeDashoffset={C * (1 - p)} />
          </svg>
          <motion.span className={st.holdCore} animate={{ scale: done ? 1.08 : 1 - p * 0.08 }} transition={{ type: 'spring', stiffness: 400, damping: 18 }}>
            {done ? <Check size={40} strokeWidth={3} /> : <span>Hold</span>}
          </motion.span>
        </button>
        <p className={st.holdHint}>{done ? 'Deal. Building your plan' : 'Press and hold'}</p>
      </div>
    </div>
  )
}
