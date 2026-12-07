import { AnimatePresence, motion } from 'motion/react'
import type { Sex } from '../db/types'
import { lbsToKg } from '../lib/plan'
import st from './Body.module.css'

export type Region = 'face' | 'chest' | 'belly' | 'arms' | 'thighs'
export type Finish = 'glow' | 'silver'

// region centres and sizes as percentages of the render
const SPOTS: Record<Region, { x: number; y: number; w: number; h: number }[]> = {
  face: [{ x: 50, y: 7, w: 44, h: 15 }],
  chest: [{ x: 50, y: 24, w: 54, h: 10 }],
  belly: [{ x: 50, y: 37.5, w: 46, h: 13 }],
  arms: [
    { x: 21, y: 31, w: 16, h: 24 },
    { x: 79, y: 31, w: 16, h: 24 },
  ],
  thighs: [
    { x: 38, y: 60, w: 22, h: 16 },
    { x: 62, y: 60, w: 22, h: 16 },
  ],
}

export const REGIONS = Object.keys(SPOTS) as Region[]

// four renders from lean to heavy, picked from BMI
export const bodyLevel = (heightCm: number, lbs: number) => {
  const bmi = lbsToKg(lbs) / (heightCm / 100) ** 2
  return bmi < 22 ? 0 : bmi < 26.5 ? 1 : bmi < 31 ? 2 : 3
}

export const bodySrc = (sex: Sex | undefined, level = 1, finish: Finish = 'glow') =>
  `${import.meta.env.BASE_URL}body/${sex === 'female' ? 'female' : 'male'}-${Math.max(0, Math.min(3, level))}-${finish}.webp`

// pre rendered figure from the CC0 MakeHuman mesh, regions tinted through a silhouette mask
export default function Body({
  sex,
  level = 1,
  finish = 'glow',
  regions = [],
  color = 'var(--accent)',
  className,
  onRegion,
}: {
  sex?: Sex
  level?: number
  finish?: Finish
  regions?: Region[]
  color?: string
  className?: string
  onRegion?: (r: Region) => void
}) {
  const url = bodySrc(sex, level, finish)
  return (
    <div className={`${st.body} ${className ?? ''}`} data-finish={finish} data-interactive={onRegion ? '' : undefined}>
      <AnimatePresence initial={false}>
        <motion.img key={url} src={url} alt="" draggable={false} decoding="async" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.45 }} />
      </AnimatePresence>
      {/* soft aura outside the silhouette plus a masked fill inside it */}
      {(['halo', 'tint'] as const).map((layer) => (
        <div
          key={layer}
          className={st[layer]}
          style={{ ['--c' as string]: color, ...(layer === 'tint' ? { WebkitMaskImage: `url(${url})`, maskImage: `url(${url})` } : null) }}
        >
          <AnimatePresence>
            {regions.flatMap((r) =>
              SPOTS[r].map((s, i) => (
                <motion.span
                  key={`${r}${i}`}
                  className={st.spot}
                  style={{ left: `${s.x}%`, top: `${s.y}%`, width: `${s.w}%`, height: `${s.h}%` }}
                  initial={{ opacity: 0, scale: 0.6 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.8 }}
                  transition={{ type: 'spring', stiffness: 200, damping: 20 }}
                />
              )),
            )}
          </AnimatePresence>
        </div>
      ))}
      {onRegion &&
        REGIONS.flatMap((r) =>
          SPOTS[r].map((s, i) => (
            <button
              key={`hit${r}${i}`}
              type="button"
              className={st.hit}
              aria-label={r}
              aria-pressed={regions.includes(r)}
              style={{ left: `${s.x}%`, top: `${s.y}%`, width: `${s.w}%`, height: `${s.h}%` }}
              onClick={() => onRegion(r)}
            />
          )),
        )}
    </div>
  )
}
