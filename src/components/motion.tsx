import { motion, type HTMLMotionProps } from 'motion/react'
import type { ReactNode } from 'react'
import { useSpringNumber } from '../lib/motion'

export function Num({ value, format = (n) => Math.round(n).toLocaleString(), className }: { value: number; format?: (n: number) => string; className?: string }) {
  const v = useSpringNumber(value)
  return <span className={className ?? 'num'}>{format(v)}</span>
}

// drops in from above and comes into focus as it scrolls into view
export function Reveal({ i = 0, children, ...rest }: { i?: number; children: ReactNode } & HTMLMotionProps<'div'>) {
  return (
    <motion.div
      initial={{ opacity: 0, y: -26, scale: 0.98, filter: 'blur(10px)' }}
      whileInView={{ opacity: 1, y: 0, scale: 1, filter: 'blur(0px)' }}
      viewport={{ once: true, amount: 0.15 }}
      transition={{ type: 'spring', stiffness: 140, damping: 17, mass: 0.9, delay: Math.min(i, 6) * 0.06 }}
      {...rest}
    >
      {children}
    </motion.div>
  )
}

export const press = { whileTap: { scale: 0.97 }, transition: { type: 'spring', stiffness: 500, damping: 30 } } as const
