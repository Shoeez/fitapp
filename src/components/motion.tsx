import { motion, type HTMLMotionProps } from 'motion/react'
import { useRef, type ReactNode } from 'react'
import { useSpringNumber } from '../lib/motion'

export function Num({ value, format = (n) => Math.round(n).toLocaleString(), className }: { value: number; format?: (n: number) => string; className?: string }) {
  const v = useSpringNumber(value)
  return <span className={className ?? 'num'}>{format(v)}</span>
}

// drops in as it nears the screen. Stagger only on first load, scrolled-to cards come in at once
export function Reveal({ i = 0, children, ...rest }: { i?: number; children: ReactNode } & HTMLMotionProps<'div'>) {
  const born = useRef(performance.now())
  return (
    <motion.div
      initial="hide"
      whileInView="show"
      viewport={{ once: true, amount: 0, margin: '0px 0px 30% 0px' }}
      variants={{
        hide: { opacity: 0, y: -18, scale: 0.985 },
        show: () => ({
          opacity: 1,
          y: 0,
          scale: 1,
          transition: { type: 'spring', stiffness: 260, damping: 26, delay: performance.now() - born.current < 600 ? Math.min(i, 6) * 0.05 : 0 },
        }),
      }}
      {...rest}
    >
      {children}
    </motion.div>
  )
}

export const press = { whileTap: { scale: 0.97 }, transition: { type: 'spring', stiffness: 500, damping: 30 } } as const
