import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import s from './Wheel.module.css'

const ITEM = 40
// degrees between rows on the drum
const STEP = 18
const RADIUS = ITEM / 2 / Math.tan(((STEP / 2) * Math.PI) / 180)

// iOS style picker. A hidden scroller takes the touch and the rows are drawn on a 3D drum
// tap the middle row to type a value instead
export default function Wheel<T extends number>({
  values,
  value,
  onChange,
  format = (v) => String(v),
  label,
  width = 96,
  decimal,
  rows = 7,
}: {
  values: T[]
  value: T
  onChange: (v: T) => void
  format?: (v: T) => string
  label: string
  width?: number
  decimal?: boolean
  rows?: number
}) {
  const ref = useRef<HTMLDivElement>(null)
  const drum = useRef<HTMLDivElement>(null)
  const idx = Math.max(0, values.indexOf(value))
  const last = useRef(idx)
  const settle = useRef(0)
  const [typing, setTyping] = useState<string | null>(null)
  const H = ITEM * rows
  const pad = (H - ITEM) / 2

  const paint = () => {
    const el = ref.current
    const d = drum.current
    if (!el || !d) return
    const pos = el.scrollTop / ITEM
    const kids = d.children
    for (let i = 0; i < kids.length; i++) {
      const k = kids[i] as HTMLElement
      const a = (i - pos) * STEP
      if (Math.abs(a) > 90) {
        k.style.visibility = 'hidden'
        continue
      }
      const near = Math.max(0, 1 - Math.abs(i - pos))
      k.style.visibility = 'visible'
      k.style.transform = `rotateX(${-a}deg) translateZ(${RADIUS}px)`
      k.style.opacity = String(0.25 + 0.75 * Math.cos((a * Math.PI) / 180) ** 3)
      k.style.color = near > 0.5 ? 'var(--text)' : ''
    }
  }

  // spin the drum to a row like a real picker, with a small overshoot at the end
  const rolling = useRef(0)
  const roll = (to: number) => {
    const el = ref.current
    if (!el) return
    cancelAnimationFrame(rolling.current)
    const from = el.scrollTop
    const end = to * ITEM
    const dist = Math.abs(end - from)
    if (dist < 1) return
    const dur = Math.min(1100, 380 + Math.sqrt(dist) * 22)
    const t0 = performance.now()
    el.style.scrollSnapType = 'none'
    const ease = (t: number) => {
      const c = 1.4
      return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2)
    }
    const step = (now: number) => {
      const t = Math.min(1, (now - t0) / dur)
      el.scrollTop = from + (end - from) * ease(t)
      paint()
      if (t < 1) rolling.current = requestAnimationFrame(step)
      else {
        rolling.current = 0
        el.style.scrollSnapType = ''
      }
    }
    rolling.current = requestAnimationFrame(step)
  }

  useLayoutEffect(() => {
    const el = ref.current
    if (el) el.scrollTop = idx * ITEM
    paint()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // follow outside changes, like switching units or typing
  useEffect(() => {
    const el = ref.current
    if (el && idx !== last.current) {
      last.current = idx
      roll(idx)
    }
  }, [idx])

  const onScroll = () => {
    paint()
    if (rolling.current) return
    const el = ref.current!
    const i = Math.max(0, Math.min(values.length - 1, Math.round(el.scrollTop / ITEM)))
    if (i !== last.current) {
      last.current = i
      navigator.vibrate?.(3)
      onChange(values[i])
    }
    clearTimeout(settle.current)
    settle.current = window.setTimeout(() => el.scrollTo({ top: i * ITEM, behavior: 'smooth' }), 140)
  }

  const go = (i: number) => ref.current?.scrollTo({ top: Math.max(0, Math.min(values.length - 1, i)) * ITEM, behavior: 'smooth' })

  const commit = () => {
    const n = Number((typing ?? '').replace(',', '.'))
    setTyping(null)
    if (!typing || !Number.isFinite(n)) return
    let best = 0
    for (let i = 1; i < values.length; i++) if (Math.abs(values[i] - n) < Math.abs(values[best] - n)) best = i
    last.current = best
    roll(best)
    onChange(values[best])
  }

  return (
    <div className={s.col} style={{ width, height: H }}>
      <div className={s.band} style={{ height: ITEM, top: pad }} />
      <div className={typing !== null ? `${s.stage} ${s.dim}` : s.stage} aria-hidden>
        <div ref={drum} className={s.drum} style={{ top: pad, height: ITEM, transform: `translateZ(${-RADIUS}px)` }}>
          {values.map((v) => (
            <div key={v} className={s.item} style={{ height: ITEM }}>
              {format(v)}
            </div>
          ))}
        </div>
      </div>
      <div
        ref={ref}
        className={s.scroll}
        onScroll={onScroll}
        role="spinbutton"
        aria-label={label}
        aria-valuenow={value}
        aria-valuetext={format(value)}
        aria-valuemin={values[0]}
        aria-valuemax={values[values.length - 1]}
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === 'ArrowUp') (e.preventDefault(), go(idx - 1))
          if (e.key === 'ArrowDown') (e.preventDefault(), go(idx + 1))
          if (e.key === 'Enter') (e.preventDefault(), setTyping(String(value)))
        }}
        onClick={(e) => {
          const r = e.currentTarget.getBoundingClientRect()
          const rows = Math.round((e.clientY - r.top - H / 2) / ITEM)
          if (rows === 0) setTyping(String(value))
          else go(idx + rows)
        }}
        style={{ paddingBlock: pad }}
      >
        {values.map((v) => (
          <div key={v} className={s.slot} style={{ height: ITEM }} />
        ))}
      </div>
      {typing !== null && (
        <input
          className={s.type}
          style={{ height: ITEM, top: pad }}
          autoFocus
          inputMode={decimal ? 'decimal' : 'numeric'}
          enterKeyHint="done"
          aria-label={`Type ${label}`}
          value={typing}
          onFocus={(e) => e.target.select()}
          onChange={(e) => setTyping(e.target.value.replace(decimal ? /[^\d.,]/g : /\D/g, '').slice(0, 6))}
          onBlur={commit}
          onKeyDown={(e) => {
            if (e.key === 'Enter') (e.currentTarget as HTMLInputElement).blur()
            if (e.key === 'Escape') setTyping(null)
          }}
        />
      )}
    </div>
  )
}
