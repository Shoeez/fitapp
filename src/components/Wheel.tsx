import { useEffect, useLayoutEffect, useRef } from 'react'
import s from './Wheel.module.css'

const ITEM = 44
const VISIBLE = 5

// iOS style picker column, scroll snaps to a row and the rows curve away from the middle
export default function Wheel<T extends number>({
  values,
  value,
  onChange,
  format = (v) => String(v),
  label,
  width = 96,
}: {
  values: T[]
  value: T
  onChange: (v: T) => void
  format?: (v: T) => string
  label: string
  width?: number
}) {
  const ref = useRef<HTMLDivElement>(null)
  const idx = Math.max(0, values.indexOf(value))
  const last = useRef(idx)
  const settle = useRef(0)

  const paint = () => {
    const el = ref.current
    if (!el) return
    const top = el.scrollTop
    const kids = el.children
    for (let i = 0; i < kids.length; i++) {
      const d = (i * ITEM - top) / ITEM
      const a = Math.min(1, Math.abs(d) / 2.6)
      const k = kids[i] as HTMLElement
      k.style.transform = `rotateX(${-d * 20}deg) translateZ(${-Math.abs(d) * 6}px)`
      k.style.opacity = String(1 - a * 0.85)
    }
  }

  useLayoutEffect(() => {
    const el = ref.current
    if (el) el.scrollTop = idx * ITEM
    paint()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // follow outside changes, like switching units
  useEffect(() => {
    const el = ref.current
    if (el && idx !== last.current) {
      last.current = idx
      el.scrollTo({ top: idx * ITEM, behavior: 'smooth' })
    }
  }, [idx])

  const onScroll = () => {
    paint()
    const el = ref.current!
    const i = Math.max(0, Math.min(values.length - 1, Math.round(el.scrollTop / ITEM)))
    if (i !== last.current) {
      last.current = i
      navigator.vibrate?.(4)
      onChange(values[i])
    }
    clearTimeout(settle.current)
    settle.current = window.setTimeout(() => el.scrollTo({ top: i * ITEM, behavior: 'smooth' }), 120)
  }

  const step = (n: number) => {
    const i = Math.max(0, Math.min(values.length - 1, idx + n))
    ref.current?.scrollTo({ top: i * ITEM, behavior: 'smooth' })
  }

  return (
    <div className={s.col} style={{ width, height: ITEM * VISIBLE }}>
      <div className={s.band} style={{ height: ITEM, top: ITEM * 2 }} />
      <div
        ref={ref}
        className={s.scroll}
        onScroll={onScroll}
        role="spinbutton"
        aria-label={label}
        aria-valuenow={value}
        aria-valuetext={format(value)}
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === 'ArrowUp') (e.preventDefault(), step(-1))
          if (e.key === 'ArrowDown') (e.preventDefault(), step(1))
        }}
        style={{ paddingBlock: ITEM * 2 }}
      >
        {values.map((v, i) => (
          <button key={v} type="button" tabIndex={-1} className={s.item} style={{ height: ITEM }} onClick={() => ref.current?.scrollTo({ top: i * ITEM, behavior: 'smooth' })}>
            {format(v)}
          </button>
        ))}
      </div>
    </div>
  )
}
