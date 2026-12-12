import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { motion, useMotionValue, useSpring, useTransform, useVelocity, animate } from 'motion/react'
import { Apple, Dumbbell, House, ChartColumn } from 'lucide-react'
import st from './TabBar.module.css'

const TABS = [
  { to: '/', label: 'Home', icon: House, match: (p: string) => p === '/' },
  { to: '/food', label: 'Food', icon: Apple, match: (p: string) => p.startsWith('/food') },
  { to: '/train', label: 'Train', icon: Dumbbell, match: (p: string) => p.startsWith('/train') },
  { to: '/progress', label: 'Report', icon: ChartColumn, match: (p: string) => p.startsWith('/progress') },
]

const PAD = 5
const springy = { type: 'spring', stiffness: 380, damping: 24, mass: 0.8 } as const

// past either end the pill moves a third as far, like pulling rubber
const rubber = (x: number, max: number) => (x < 0 ? x * 0.3 : x > max ? max + (x - max) * 0.3 : x)

export default function TabBar() {
  const { pathname } = useLocation()
  const nav = useNavigate()
  // pages like Settings match no tab, tapping any tab still leaves them
  const matched = TABS.findIndex((t) => t.match(pathname))
  const active = Math.max(0, matched)
  const bar = useRef<HTMLDivElement>(null)
  const [tabW, setTabW] = useState(0)
  const [hover, setHover] = useState<number | null>(null)
  const drag = useRef<{ x0: number; moved: boolean } | null>(null)

  const x = useMotionValue(0)
  const vx = useVelocity(x)
  // the pill stretches along the way it moves and thins a little, then settles
  const stretch = useSpring(useTransform(vx, (v) => 1 + Math.min(Math.abs(v) / 2600, 0.38)), { stiffness: 500, damping: 30 })
  const squash = useTransform(stretch, (s) => 1 - (s - 1) * 0.35)
  const over = useMotionValue(0)
  const barScale = useSpring(useTransform(over, (o) => 1 + Math.min(Math.abs(o), 60) / 900), { stiffness: 420, damping: 22 })
  const origin = useTransform(over, (o) => (o < 0 ? '100% 50%' : '0% 50%'))

  useLayoutEffect(() => {
    const el = bar.current
    if (!el) return
    const measure = () => setTabW((el.clientWidth - PAD * 2) / TABS.length)
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  useEffect(() => {
    if (!tabW || drag.current) return
    animate(x, active * tabW, springy)
  }, [active, tabW, x])

  const max = tabW * (TABS.length - 1)
  const indexAt = (px: number) => Math.max(0, Math.min(TABS.length - 1, Math.round(px / tabW)))

  const onDown = (e: React.PointerEvent) => {
    if (!tabW) return
    drag.current = { x0: e.clientX, moved: false }
    ;(e.target as Element).setPointerCapture?.(e.pointerId)
  }
  const onMove = (e: React.PointerEvent) => {
    const d = drag.current
    if (!d) return
    if (!d.moved && Math.abs(e.clientX - d.x0) < 6) return
    d.moved = true
    const left = bar.current!.getBoundingClientRect().left + PAD
    const px = e.clientX - left - tabW / 2
    x.set(rubber(px, max))
    over.set(px < 0 ? px : px > max ? px - max : 0)
    setHover(indexAt(px))
  }
  const onUp = (e: React.PointerEvent) => {
    const d = drag.current
    drag.current = null
    over.set(0)
    setHover(null)
    if (!d) return
    const left = bar.current!.getBoundingClientRect().left + PAD
    const i = indexAt(e.clientX - left - tabW / 2)
    animate(x, i * tabW, springy)
    if (i !== matched) {
      navigator.vibrate?.(8)
      nav(TABS[i].to)
    }
  }

  const lit = hover ?? active
  return (
    <nav className={st.wrap} aria-label="Main">
      <motion.div
        ref={bar}
        className={st.bar}
        style={{ scaleX: barScale, transformOrigin: origin }}
        initial={{ y: 40, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ type: 'spring', stiffness: 300, damping: 26, delay: 0.1 }}
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={onUp}
      >
        {tabW > 0 && <motion.span className={st.pill} style={{ x, width: tabW, scaleX: stretch, scaleY: squash }} />}
        {TABS.map(({ to, label, icon: Icon }, i) => {
          const on = i === lit
          return (
            <a
              key={to}
              href={`#${to}`}
              className={on ? `${st.tab} ${st.on}` : st.tab}
              aria-current={i === active ? 'page' : undefined}
              onClick={(e) => {
                e.preventDefault()
                if (e.detail === 0) nav(to)
              }}
              draggable={false}
            >
              <motion.span className={st.icon} animate={{ scale: on ? 1.1 : 1, y: on ? -1 : 0 }} transition={{ type: 'spring', stiffness: 500, damping: 18 }}>
                <Icon size={20} strokeWidth={on ? 2.1 : 1.8} />
              </motion.span>
              <span className={st.label}>{label}</span>
            </a>
          )
        })}
      </motion.div>
    </nav>
  )
}
