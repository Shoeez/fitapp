import { motion, type HTMLMotionProps } from 'motion/react'
import type { ReactNode } from 'react'
import { useSpringNumber } from '../lib/motion'

export function Num({ value, format = (n) => Math.round(n).toLocaleString(), className }: { value: number; format?: (n: number) => string; className?: string }) {
  const v = useSpringNumber(value)
  return <span className={className ?? 'num'}>{format(v)}</span>
}

// quick fade only, one entrance moment per screen is enough
export function Reveal({ i = 0, children, ...rest }: { i?: number; children: ReactNode } & HTMLMotionProps<'div'>) {
  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.2, delay: Math.min(i, 3) * 0.03 }} {...rest}>
      {children}
    </motion.div>
  )
}

export const press = { whileTap: { scale: 0.97 }, transition: { type: 'spring', stiffness: 500, damping: 30 } } as const
