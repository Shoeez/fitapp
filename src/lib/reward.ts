import { unlockAudio } from './beep'

let ctx: AudioContext | null = null
const audio = () => {
  unlockAudio()
  try {
    ctx ??= new AudioContext()
    if (ctx.state === 'suspended') ctx.resume()
  } catch {
    ctx = null
  }
  return ctx
}

// iOS has no vibrate, but toggling a switch input gives a light tap (iOS 18 and up)
let sw: HTMLLabelElement | null = null
export const haptic = () => {
  if (navigator.vibrate?.(12)) return
  try {
    if (!sw) {
      sw = document.createElement('label')
      sw.style.cssText = 'position:fixed;left:-99px;top:0;width:1px;height:1px;overflow:hidden;opacity:0'
      const i = document.createElement('input')
      i.type = 'checkbox'
      i.setAttribute('switch', '')
      sw.appendChild(i)
      document.body.appendChild(sw)
    }
    sw.click()
  } catch {
    // no haptics here
  }
}

// a run of taps, each at its own delay in ms
export const ticks = (at: number[]) => at.forEach((ms) => setTimeout(haptic, ms))

const tone = (c: AudioContext, f: number, at: number, len: number, vol: number, type: OscillatorType = 'sine') => {
  const o = c.createOscillator()
  const g = c.createGain()
  o.type = type
  o.frequency.setValueAtTime(f, at)
  g.gain.setValueAtTime(0.0001, at)
  g.gain.exponentialRampToValueAtTime(vol, at + 0.012)
  g.gain.exponentialRampToValueAtTime(0.0001, at + len)
  o.connect(g).connect(c.destination)
  o.start(at)
  o.stop(at + len + 0.05)
}

// rising ticks while the ring draws, then a warm landing chord
export const ringSound = (drawMs: number) => {
  if (!sounds()) return
  const c = audio()
  if (!c) return
  const t = c.currentTime + 0.01
  for (let i = 0; i < 8; i++) tone(c, 420 + i * 70, t + (i * drawMs) / 8000, 0.06, 0.05, 'sine')
  const land = t + drawMs / 1000 + 0.05
  tone(c, 110, land, 0.35, 0.22, 'sine')
  ;[523, 659, 784, 1047].forEach((f, i) => tone(c, f, land + 0.02 + i * 0.05, 0.7, 0.1, 'triangle'))
}

export const sounds = () => localStorage.getItem('sounds') !== 'off'

// short bright pop for a set, rising chord for big moments
export const chime = (kind: 'set' | 'done' | 'big') => {
  if (!sounds()) return
  const c = audio()
  if (!c) return
  const t = c.currentTime + 0.01
  if (kind === 'set') {
    tone(c, 660, t, 0.12, 0.18, 'triangle')
    tone(c, 990, t + 0.06, 0.18, 0.14, 'triangle')
  } else {
    const notes = kind === 'done' ? [523, 659, 784] : [523, 659, 784, 1047, 1319]
    notes.forEach((f, i) => tone(c, f, t + i * 0.08, 0.5, 0.13, 'triangle'))
    tone(c, notes[notes.length - 1] * 2, t + notes.length * 0.08, 0.7, 0.05)
  }
}

// confetti on one shared canvas over everything
type P = { x: number; y: number; vx: number; vy: number; r: number; vr: number; s: number; c: string; life: number; shape: number }
let cv: HTMLCanvasElement | null = null
let parts: P[] = []
let raf = 0
const COLORS = ['#ff7a45', '#ffb38a', '#ffffff', '#5fd4e6', '#ffd166', '#7bd88f']

const loop = () => {
  const c = cv!.getContext('2d')!
  const dpr = Math.min(2, devicePixelRatio || 1)
  const W = innerWidth, H = innerHeight
  if (cv!.width !== W * dpr) {
    cv!.width = W * dpr
    cv!.height = H * dpr
  }
  c.setTransform(dpr, 0, 0, dpr, 0, 0)
  c.clearRect(0, 0, W, H)
  parts = parts.filter((p) => p.life > 0 && p.y < H + 40)
  for (const p of parts) {
    p.vy += 0.32
    p.vx *= 0.985
    p.vy *= 0.985
    p.x += p.vx
    p.y += p.vy
    p.r += p.vr
    p.life -= 1
    c.save()
    c.globalAlpha = Math.min(1, p.life / 30)
    c.translate(p.x, p.y)
    c.rotate(p.r)
    c.fillStyle = p.c
    if (p.shape) c.fillRect(-p.s / 2, -p.s / 4, p.s, p.s / 2)
    else {
      c.beginPath()
      c.arc(0, 0, p.s / 2.6, 0, Math.PI * 2)
      c.fill()
    }
    c.restore()
  }
  if (parts.length) raf = requestAnimationFrame(loop)
  else {
    raf = 0
    c.clearRect(0, 0, W, H)
  }
}

export const burst = (x: number, y: number, n = 24, power = 1) => {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
  if (!cv) {
    cv = document.createElement('canvas')
    cv.style.cssText = 'position:fixed;inset:0;width:100vw;height:100vh;pointer-events:none;z-index:200'
    document.body.appendChild(cv)
  }
  for (let i = 0; i < n; i++) {
    const a = -Math.PI / 2 + (Math.random() - 0.5) * Math.PI * 1.1
    const v = (5 + Math.random() * 7) * power
    parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, r: Math.random() * 6, vr: (Math.random() - 0.5) * 0.4, s: 6 + Math.random() * 6, c: COLORS[i % COLORS.length], life: 70 + Math.random() * 40, shape: i % 3 ? 1 : 0 })
  }
  if (!raf) raf = requestAnimationFrame(loop)
}

// confetti falling across the whole screen
export const rain = (n = 120) => {
  for (let i = 0; i < 5; i++) setTimeout(() => burst(innerWidth * (0.1 + i * 0.2), innerHeight * 0.35, n / 5, 1.3), i * 90)
}

export const fromEl = (el: Element | null, n = 18, power = 0.7) => {
  if (!el) return
  const r = el.getBoundingClientRect()
  burst(r.left + r.width / 2, r.top + r.height / 2, n, power)
}

// big full screen moment, rendered by <Celebrations />
export type Moment = { title: string; sub?: string; icon?: 'trophy' | 'flame' | 'scale' | 'dumbbell' | 'star' | 'drop'; stats?: { label: string; value: string }[]; small?: boolean; check?: boolean; share?: import('./share').Card }
export const celebrate = (m: Moment) => window.dispatchEvent(new CustomEvent<Moment>('celebrate', { detail: m }))
