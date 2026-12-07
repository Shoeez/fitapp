import { useEffect, useState } from 'react'
import { animate, useReducedMotion } from 'motion/react'

export const spring = { type: 'spring', bounce: 0, duration: 0.45 } as const
export const softSpring = { type: 'spring', bounce: 0, duration: 0.6 } as const
export const bouncy = { type: 'spring', bounce: 0.15, duration: 0.4 } as const

// springs a number toward its target whenever it changes
export function useSpringNumber(target: number, opts: { stiffness?: number; damping?: number; from?: number } = {}) {
  const reduce = useReducedMotion()
  const [v, setV] = useState(opts.from ?? 0)
  useEffect(() => {
    if (reduce) {
      setV(target)
      return
    }
    const c = animate(v, target, { type: 'spring', stiffness: opts.stiffness ?? 90, damping: opts.damping ?? 20, onUpdate: setV })
    return () => c.stop()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [target, reduce])
  return v
}
