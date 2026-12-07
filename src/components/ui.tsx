import { useEffect, type ButtonHTMLAttributes, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { X } from 'lucide-react'
import s from './ui.module.css'

export const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(' ')

export function Page({ children, bare, glow }: { children: ReactNode; bare?: boolean; glow?: string }) {
  return (
    <main className={cx(s.page, bare && s.pageBare)} style={{ position: 'relative', isolation: 'isolate' }}>
      {glow && <div className={s.glow} style={{ background: glow }} aria-hidden />}
      {children}
    </main>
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

export function BarHeader({ left, title, right }: { left?: ReactNode; title?: ReactNode; right?: ReactNode }) {
  return (
    <header className={s.header}>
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

type BtnProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'primary' | 'accent' | 'secondary' | 'ghost' | 'danger'
  block?: boolean
  small?: boolean
}

export function Button({ variant = 'primary', block, small, className, ...rest }: BtnProps) {
  const v = { primary: s.btnPrimary, accent: s.btnAccent, secondary: s.btnSecondary, ghost: s.btnGhost, danger: s.btnDanger }[variant]
  return <button type="button" className={cx(s.btn, v, block && s.btnBlock, small && s.btnSm, className)} {...rest} />
}

export function IconButton({ plain, className, ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { plain?: boolean }) {
  return <button type="button" className={cx(s.iconBtn, plain && s.iconBtnPlain, className)} {...rest} />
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
  if (!open) return null
  return createPortal(
    <>
      <div className={s.backdrop} onClick={onClose} />
      <div className={s.sheet} role="dialog" aria-modal="true">
        <div className={s.sheetHandle} />
        <div className={s.sheetHead}>
          <div className={s.sheetTitle}>{title}</div>
          {action ?? (
            <IconButton onClick={onClose} aria-label="Close" style={{ width: 36, height: 36 }}>
              <X size={18} />
            </IconButton>
          )}
        </div>
        <div className={s.sheetBody}>{children}</div>
      </div>
    </>,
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
        <button
          key={it.id}
          type="button"
          role="tab"
          aria-selected={value === it.id}
          className={cx(s.chip, value === it.id && s.chipOn)}
          onClick={() => onChange(it.id)}
        >
          {it.label}
        </button>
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
