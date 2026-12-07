import { motion, type HTMLMotionProps } from 'motion/react'
import type { ReactNode } from 'react'
import { softSpring, useSpringNumber } from '../lib/motion'

export function Num({ value, format = (n) => Math.round(n).toLocaleString(), className }: { value: number; format?: (n: number) => string; className?: string }) {
  const v = useSpringNumber(value)
  return <span className={className ?? 'num'}>{format(v)}</span>
}

// fades and lifts content in, staggered by index
export function Reveal({ i = 0, children, ...rest }: { i?: number; children: ReactNode } & HTMLMotionProps<'div'>) {
  return (
    <motion.div initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} transition={{ ...softSpring, delay: 0.04 + i * 0.05 }} {...rest}>
      {children}
    </motion.div>
  )
}

export const press = { whileTap: { scale: 0.97 }, transition: { type: 'spring', stiffness: 500, damping: 30 } } as const
