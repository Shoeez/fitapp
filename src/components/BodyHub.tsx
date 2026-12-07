import { useState, type ComponentType } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import Body, { type Region } from './Body'
import type { Sex } from '../db/types'
import st from './BodyHub.module.css'

export interface HubNode {
  id: string
  label: string
  value: string
  icon: ComponentType<{ size?: number; strokeWidth?: number }>
  detail: string
  regions: Region[]
}

// node positions in percent of the hub box, roughly on an orbit around the figure
const POS = [
  { x: 20, y: 20 },
  { x: 80, y: 20 },
  { x: 17, y: 60 },
  { x: 83, y: 60 },
  { x: 50, y: 89 },
]

export default function BodyHub({ nodes, color = 'var(--gold)', initial = 1, sex, level }: { nodes: HubNode[]; color?: string; initial?: number; sex?: Sex; level?: number }) {
  const [sel, setSel] = useState(initial)
  const active = nodes[sel]
  return (
    <div>
      <div className={st.hub} style={{ ['--hub' as string]: color }}>
        <svg className={st.orbit} viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden>
          <motion.ellipse
            cx="50"
            cy="56"
            rx="36"
            ry="38"
            fill="none"
            stroke="currentColor"
            strokeOpacity="0.28"
            strokeWidth="0.35"
            vectorEffect="non-scaling-stroke"
            initial={{ pathLength: 0 }}
            animate={{ pathLength: 1 }}
            transition={{ duration: 1.4, ease: [0.2, 0.8, 0.2, 1] }}
          />
          {[
            [POS[0], POS[1]],
            [POS[2], POS[4]],
            [POS[3], POS[4]],
            [POS[0], POS[2]],
            [POS[1], POS[3]],
          ].map(([a, b], i) => (
            <motion.path
              key={i}
              d={`M ${a.x} ${a.y} Q 50 ${(a.y + b.y) / 2 - 4} ${b.x} ${b.y}`}
              fill="none"
              stroke="currentColor"
              strokeOpacity="0.18"
              strokeWidth="0.3"
              vectorEffect="non-scaling-stroke"
              initial={{ pathLength: 0 }}
              animate={{ pathLength: 1 }}
              transition={{ duration: 1.1, delay: 0.3 + i * 0.08, ease: [0.2, 0.8, 0.2, 1] }}
            />
          ))}
        </svg>
        <div className={st.dots} aria-hidden>
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <span key={i} style={{ animationDelay: `${-i * 2.2}s` }} />
          ))}
        </div>

        <motion.div className={st.figure} initial={{ opacity: 0, y: 20, scale: 0.96 }} animate={{ opacity: 1, y: 0, scale: 1 }} transition={{ type: 'spring', stiffness: 120, damping: 20, delay: 0.1 }}>
          <Body sex={sex} level={level} finish="glow" regions={active?.regions} color="#ff9a4a" />
        </motion.div>

        {nodes.slice(0, 5).map((n, i) => {
          const on = i === sel
          const Icon = n.icon
          return (
            <motion.button
              key={n.id}
              type="button"
              className={st.node}
              style={{ left: `${POS[i].x}%`, top: `${POS[i].y}%` }}
              onClick={() => setSel(i)}
              aria-pressed={on}
              initial={{ opacity: 0, scale: 0.6 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ type: 'spring', stiffness: 260, damping: 18, delay: 0.35 + i * 0.07 }}
              whileTap={{ scale: 0.9 }}
            >
              <motion.span
                className={st.circle}
                data-on={on || undefined}
                animate={{ width: on ? 66 : 50, height: on ? 66 : 50 }}
                transition={{ type: 'spring', stiffness: 420, damping: 24 }}
              >
                <Icon size={on ? 24 : 19} strokeWidth={1.7} />
              </motion.span>
              <span className={st.label} data-on={on || undefined}>
                {n.label}
              </span>
              <span className={st.value} data-on={on || undefined}>
                {n.value}
              </span>
            </motion.button>
          )
        })}
      </div>
      <div className={st.caption}>
        <AnimatePresence mode="wait">
          <motion.p
            key={active?.id}
            initial={{ opacity: 0, y: 8, filter: 'blur(4px)' }}
            animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
            exit={{ opacity: 0, y: -6, filter: 'blur(4px)' }}
            transition={{ duration: 0.25 }}
          >
            {active?.detail}
          </motion.p>
        </AnimatePresence>
      </div>
    </div>
  )
}
