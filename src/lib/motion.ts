import { useEffect, useState } from 'react'
import { animate, useReducedMotion } from 'motion/react'

export const spring = { type: 'spring', stiffness: 380, damping: 32, mass: 0.9 } as const
export const softSpring = { type: 'spring', stiffness: 170, damping: 24 } as const
export const bouncy = { type: 'spring', stiffness: 520, damping: 22 } as const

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
