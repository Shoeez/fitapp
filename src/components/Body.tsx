import { AnimatePresence, motion } from 'motion/react'
import type { Sex } from '../db/types'
import st from './Body.module.css'

export type Region = 'face' | 'chest' | 'belly' | 'arms' | 'thighs' | 'full'

// centres in the 320x880 render, as percentages
const SPOTS: Record<Region, { x: number; y: number; w: number; h: number }[]> = {
  face: [{ x: 50, y: 8.5, w: 30, h: 9 }],
  chest: [{ x: 50, y: 26, w: 52, h: 9 }],
  belly: [{ x: 50, y: 38, w: 44, h: 12 }],
  arms: [
    { x: 17, y: 32, w: 18, h: 22 },
    { x: 83, y: 32, w: 18, h: 22 },
  ],
  thighs: [
    { x: 38, y: 61, w: 22, h: 16 },
    { x: 62, y: 61, w: 22, h: 16 },
  ],
  full: [{ x: 50, y: 45, w: 110, h: 100 }],
}

const src = (sex?: Sex) => `${import.meta.env.BASE_URL}body/${sex === 'female' ? 'female' : 'male'}.webp`

// rendered clay figure from the CC0 MakeHuman base mesh, regions tinted through a silhouette mask
export default function Body({ sex, regions = [], color = 'var(--accent)', className }: { sex?: Sex; regions?: Region[]; color?: string; className?: string }) {
  const url = src(sex)
  return (
    <div className={`${st.body} ${className ?? ''}`}>
      <img src={url} alt="" draggable={false} decoding="async" />
      <div className={st.tint} style={{ WebkitMaskImage: `url(${url})`, maskImage: `url(${url})`, ['--c' as string]: color }}>
        <AnimatePresence>
          {regions.flatMap((r) =>
            SPOTS[r].map((s, i) => (
              <motion.span
                key={`${r}${i}`}
                className={st.spot}
                style={{ left: `${s.x}%`, top: `${s.y}%`, width: `${s.w}%`, height: `${s.h}%` }}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.35 }}
              />
            )),
          )}
        </AnimatePresence>
      </div>
    </div>
  )
}
