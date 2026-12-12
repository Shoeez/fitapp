import { useEffect, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { X } from 'lucide-react'
import { AnimatePresence, motion, useDragControls, type HTMLMotionProps, type PanInfo } from 'motion/react'
import { spring } from '../lib/motion'
import s from './ui.module.css'

export const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(' ')

export type Tone = 'dawn' | 'dusk' | 'sage' | 'graphite' | 'ember'

// three soft lights per mood, each drifting on its own slow loop
const TONES: Record<Tone, [string, string, string]> = {
  dawn: ['rgba(64, 128, 150, 0.5)', 'rgba(176, 138, 70, 0.45)', 'rgba(90, 80, 160, 0.25)'],
  dusk: ['rgba(46, 70, 140, 0.7)', 'rgba(196, 128, 44, 0.42)', 'rgba(80, 60, 150, 0.3)'],
  sage: ['rgba(118, 164, 116, 0.42)', 'rgba(80, 120, 90, 0.3)', 'rgba(60, 110, 130, 0.25)'],
  graphite: ['rgba(120, 130, 160, 0.3)', 'rgba(90, 100, 130, 0.2)', 'rgba(150, 120, 90, 0.16)'],
  ember: ['rgba(255, 122, 69, 0.32)', 'rgba(90, 80, 160, 0.3)', 'rgba(196, 128, 44, 0.22)'],
}

// push pages slide in from the right like an iOS stack
export const PUSH = {
  initial: { opacity: 0, x: 60 },
  animate: { opacity: 1, x: 0 },
  transition: { type: 'spring' as const, stiffness: 420, damping: 38 },
}

export function Page({ children, bare, tone, push }: { children: ReactNode; bare?: boolean; tone?: Tone; push?: boolean }) {
  return (
    <motion.main
      className={cx(s.page, bare && s.pageBare)}
      style={{ position: 'relative', isolation: 'isolate' }}
      {...(push ? PUSH : { initial: { opacity: 0, y: 10 }, animate: { opacity: 1, y: 0 }, transition: { type: 'spring', stiffness: 300, damping: 30 } })}
    >
      {tone && (
        <motion.div className={s.atmos} aria-hidden initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 1.2 }}>
          {TONES[tone].map((c, i) => (
            <span key={i} className={s.blob} data-i={i} style={{ background: `radial-gradient(closest-side, ${c}, transparent)` }} />
          ))}
        </motion.div>
      )}
      {children}
    </motion.main>
  )
}

export function Header({ eyebrow, title, actions }: { eyebrow?: ReactNode; title: ReactNode; actions?: ReactNode }) {
  return (
    <header className={s.header}>
      <div className={s.headerText}>
        {eyebrow && <div className={s.eyebrow}>{eyebrow}</div>}
        <h1 className={s.title}>{title}</h1>
      </div>
      {actions && <div className={s.headerActions}>{actions}</div>}
    </header>
  )
}

// stays pinned while the page scrolls so back is always in reach
export function BarHeader({ left, title, right }: { left?: ReactNode; title?: ReactNode; right?: ReactNode }) {
  return (
    <header className={cx(s.header, s.barHeader)}>
      <div style={{ width: 44, flexShrink: 0 }}>{left}</div>
      <div className={s.titleSm}>{title}</div>
      <div style={{ minWidth: 44, flexShrink: 0, display: 'flex', justifyContent: 'flex-end' }}>{right}</div>
    </header>
  )
}

export function Section({ title, link, children }: { title?: ReactNode; link?: ReactNode; children: ReactNode }) {
  return (
    <section className={s.section}>
      {(title || link) && (
        <div className={s.sectionHead}>
          <h2 className={s.sectionTitle}>{title}</h2>
          {link && <div className={s.sectionLink}>{link}</div>}
        </div>
      )}
      {children}
    </section>
  )
}

type BtnProps = Omit<HTMLMotionProps<'button'>, 'children'> & {
  children?: ReactNode
  variant?: 'primary' | 'accent' | 'secondary' | 'ghost' | 'danger'
  block?: boolean
  small?: boolean
}

export function Button({ variant = 'primary', block, small, className, ...rest }: BtnProps) {
  const v = { primary: s.btnPrimary, accent: s.btnAccent, secondary: s.btnSecondary, ghost: s.btnGhost, danger: s.btnDanger }[variant]
  return (
    <motion.button
      type="button"
      whileTap={{ scale: 0.96 }}
      transition={{ type: 'spring', stiffness: 600, damping: 30 }}
      className={cx(s.btn, v, block && s.btnBlock, small && s.btnSm, className)}
      {...rest}
    />
  )
}

export function IconButton({ plain, className, ...rest }: Omit<HTMLMotionProps<'button'>, 'children'> & { plain?: boolean; children?: ReactNode }) {
  return (
    <motion.button
      type="button"
      whileTap={{ scale: 0.88 }}
      transition={{ type: 'spring', stiffness: 600, damping: 28 }}
      className={cx(s.iconBtn, plain && s.iconBtnPlain, className)}
      {...rest}
    />
  )
}

// card that springs when pressed
export function PressCard({ className, ...rest }: HTMLMotionProps<'button'>) {
  return (
    <motion.button
      type="button"
      whileTap={{ scale: 0.975 }}
      transition={{ type: 'spring', stiffness: 500, damping: 30 }}
      className={cx(s.card, s.cardPress, className)}
      {...rest}
    />
  )
}

export function Ring({
  value,
  size = 64,
  stroke = 5,
  color = 'var(--text)',
  track = 'var(--surface-3)',
  children,
}: {
  value: number
  size?: number
  stroke?: number
  color?: string
  track?: string
  children?: ReactNode
}) {
  const r = (size - stroke) / 2
  const c = 2 * Math.PI * r
  const v = Math.max(0, Math.min(1, value))
  return (
    <div style={{ position: 'relative', width: size, height: size, flexShrink: 0 }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} style={{ transform: 'rotate(-90deg)' }}>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={track} strokeWidth={stroke} />
        {v > 0 && (
          <circle
            cx={size / 2}
            cy={size / 2}
            r={r}
            fill="none"
            stroke={color}
            strokeWidth={stroke}
            strokeLinecap="round"
            strokeDasharray={c}
            strokeDashoffset={c * (1 - v)}
            style={{ transition: 'stroke-dashoffset 0.6s var(--ease)' }}
          />
        )}
      </svg>
      {children && (
        <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          {children}
        </div>
      )}
    </div>
  )
}

export function Sheet({
  open,
  onClose,
  title,
  action,
  children,
}: {
  open: boolean
  onClose: () => void
  title?: ReactNode
  action?: ReactNode
  children: ReactNode
}) {
  useEffect(() => {
    if (!open) return
    document.body.classList.add('scroll-locked')
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => {
      document.body.classList.remove('scroll-locked')
      window.removeEventListener('keydown', onKey)
    }
  }, [open, onClose])
  const controls = useDragControls()
  const onDragEnd = (_: unknown, info: PanInfo) => {
    if (info.offset.y > 110 || info.velocity.y > 600) onClose()
  }
  return createPortal(
    <AnimatePresence>
      {open && (
        <>
          <motion.div className={s.backdrop} onClick={onClose} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.2 }} />
          <motion.div
            className={s.sheet}
            role="dialog"
            aria-modal="true"
            initial={{ y: '100%' }}
            animate={{ y: 0 }}
            exit={{ y: '100%' }}
            transition={spring}
            drag="y"
            dragListener={false}
            dragConstraints={{ top: 0, bottom: 0 }}
            dragElastic={{ top: 0.05, bottom: 0.9 }}
            onDragEnd={onDragEnd}
            dragControls={controls}
          >
            <div className={s.sheetGrab} onPointerDown={(e) => controls.start(e)} style={{ touchAction: 'none' }}>
              <div className={s.sheetHandle} />
            </div>
            <div className={s.sheetHead} onPointerDown={(e) => controls.start(e)} style={{ touchAction: 'none' }}>
              <div className={s.sheetTitle}>{title}</div>
              {action ?? (
                <IconButton onClick={onClose} aria-label="Close" style={{ width: 36, height: 36 }}>
                  <X size={18} />
                </IconButton>
              )}
            </div>
            <div className={s.sheetBody}>{children}</div>
          </motion.div>
        </>
      )}
    </AnimatePresence>,
    document.body,
  )
}

export function Stepper({
  value,
  onChange,
  min = 0,
  max = 999,
  step = 1,
  format,
}: {
  value: number
  onChange: (v: number) => void
  min?: number
  max?: number
  step?: number
  format?: (v: number) => ReactNode
}) {
  return (
    <div className={s.stepper}>
      <button type="button" aria-label="Decrease" onClick={() => onChange(Math.max(min, value - step))}>
        −
      </button>
      <span className={cx(s.stepperValue, 'num')}>{format ? format(value) : value}</span>
      <button type="button" aria-label="Increase" onClick={() => onChange(Math.min(max, value + step))}>
        +
      </button>
    </div>
  )
}

export function Chips<T extends string>({
  items,
  value,
  onChange,
}: {
  items: { id: T; label: string }[]
  value: T
  onChange: (v: T) => void
}) {
  return (
    <div className={s.chips} role="tablist">
      {items.map((it) => (
        <motion.button
          key={it.id}
          type="button"
          role="tab"
          aria-selected={value === it.id}
          className={cx(s.chip, value === it.id && s.chipOn)}
          onClick={() => onChange(it.id)}
          whileTap={{ scale: 0.94 }}
          transition={{ type: 'spring', stiffness: 600, damping: 28 }}
        >
          {it.label}
        </motion.button>
      ))}
    </div>
  )
}

export function Empty({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className={s.empty}>
      <strong>{title}</strong>
      {children}
    </div>
  )
}

export { s as ui }
