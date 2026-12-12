import { useEffect, useRef, useState } from 'react'
import { motion } from 'motion/react'
import { Check, Fingerprint } from 'lucide-react'
import { burst, chime, haptic } from '../../lib/reward'
import { fmtDate } from '../../lib/date'
import st from './Commit.module.css'

const HOLD = 1800

// hold to sign: each promise ticks in turn, then your name writes itself on the line
export default function Commit({ name, lines, onDone }: { name: string; lines: string[]; onDone: () => void }) {
  const [p, setP] = useState(0)
  const [done, setDone] = useState(false)
  const raf = useRef(0)
  const start = useRef(0)
  const ticked = useRef(0)
  const card = useRef<HTMLDivElement>(null)
  const pRef = useRef(0)
  const set = (v: number) => {
    pRef.current = v
    setP(v)
  }

  // the signature takes the last third, the ticks share the rest
  const tickAt = (k: number) => ((k + 1) / lines.length) * 0.66

  const stop = () => {
    cancelAnimationFrame(raf.current)
    if (done) return
    const from = performance.now()
    const v0 = pRef.current
    const back = () => {
      const v = Math.max(0, v0 - (performance.now() - from) / 400)
      set(v)
      ticked.current = lines.filter((_, k) => v >= tickAt(k)).length
      if (v > 0) raf.current = requestAnimationFrame(back)
    }
    raf.current = requestAnimationFrame(back)
  }

  const begin = (e: React.PointerEvent) => {
    if (done) return
    ;(e.target as HTMLElement).setPointerCapture?.(e.pointerId)
    haptic()
    cancelAnimationFrame(raf.current)
    start.current = performance.now() - pRef.current * HOLD
    const run = () => {
      const v = Math.min(1, (performance.now() - start.current) / HOLD)
      set(v)
      const n = lines.filter((_, k) => v >= tickAt(k)).length
      if (n > ticked.current) {
        ticked.current = n
        haptic(18)
      }
      if (v >= 1) {
        setDone(true)
        chime('big')
        const r = card.current?.getBoundingClientRect()
        if (r) burst(r.left + r.width / 2, r.bottom - 40, 50, 1)
        setTimeout(onDone, 1400)
        return
      }
      raf.current = requestAnimationFrame(run)
    }
    raf.current = requestAnimationFrame(run)
  }

  useEffect(() => () => cancelAnimationFrame(raf.current), [])

  const sig = Math.max(0, Math.min(1, (p - 0.66) / 0.34))
  return (
    <div className={st.wrap}>
      <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ type: 'spring', stiffness: 200, damping: 24 }}>
        <div className={st.kicker}>Last step</div>
        <h1 className={st.title}>Make it a promise</h1>
      </motion.div>

      <motion.div
        ref={card}
        className={st.card}
        data-done={done || undefined}
        initial={{ opacity: 0, y: 24, rotateX: 8 }}
        animate={{ opacity: 1, y: 0, rotateX: 0, scale: done ? 1.02 : 1 }}
        transition={{ type: 'spring', stiffness: 180, damping: 22, delay: 0.05 }}
      >
        <div className={st.cardHead}>
          <span>I, {name}, will</span>
          <span className={st.date}>{fmtDate(Date.now(), { month: 'short', day: 'numeric' })}</span>
        </div>
        <ol className={st.list}>
          {lines.map((l, k) => {
            const on = p >= tickAt(k) || done
            return (
              <motion.li key={l} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.2 + k * 0.09 }} data-on={on || undefined}>
                <svg viewBox="0 0 24 24" className={st.tick} aria-hidden>
                  <circle cx="12" cy="12" r="10.5" className={st.tickRing} />
                  <motion.circle cx="12" cy="12" r="10.5" className={st.tickFill} initial={false} animate={{ scale: on ? 1 : 0, opacity: on ? 1 : 0 }} transition={{ type: 'spring', stiffness: 500, damping: 24 }} />
                  <motion.path d="M7.5 12.4l3 3 6-6.6" className={st.tickMark} initial={false} animate={{ pathLength: on ? 1 : 0 }} transition={{ duration: 0.22, delay: on ? 0.06 : 0 }} />
                </svg>
                <span>{l}</span>
              </motion.li>
            )
          })}
        </ol>
        <div className={st.sign}>
          <div className={st.sigName} style={{ clipPath: `inset(0 ${100 - sig * 100}% 0 0)` }}>
            {name}
          </div>
          <div className={st.sigLine}>
            <motion.i style={{ scaleX: sig }} />
          </div>
          <div className={st.sigLabel}>Signed</div>
        </div>
      </motion.div>

      <div className={st.bottom}>
        <button
          type="button"
          className={st.hold}
          data-done={done || undefined}
          onPointerDown={begin}
          onPointerUp={stop}
          onPointerCancel={stop}
          onContextMenu={(e) => e.preventDefault()}
          aria-label="Press and hold to commit"
        >
          <span className={st.fill} style={{ transform: `scaleX(${done ? 1 : p})` }} />
          <span className={st.label}>
            {done ? (
              <>
                <Check size={20} strokeWidth={3} /> Deal
              </>
            ) : (
              <>
                <Fingerprint size={20} /> {p > 0 ? 'Keep holding' : 'Hold to sign'}
              </>
            )}
          </span>
        </button>
        <p className={st.hint}>{done ? 'Building your plan' : 'Small things, most days. That is the whole plan.'}</p>
      </div>
    </div>
  )
}
