import { useEffect, useRef } from 'react'
import type { Sex } from '../db/types'
import type { Region } from './Body'

// surface points sampled from the CC0 MakeHuman body, same points on every size so they can morph
type Cloud = { n: number; p: Float32Array; nz: Float32Array; nx: Float32Array }
const cache = new Map<string, Promise<Cloud>>()

const load = (sex: Sex, level: number) => {
  const key = `${sex}-${level}`
  if (!cache.has(key)) {
    cache.set(
      key,
      fetch(`${import.meta.env.BASE_URL}body/pts/${key}.pts`)
        .then((r) => r.arrayBuffer())
        .then((buf) => {
          const v = new DataView(buf)
          const n = buf.byteLength / 9
          const p = new Float32Array(n * 3)
          const nz = new Float32Array(n)
          const nx = new Float32Array(n)
          for (let i = 0; i < n; i++) {
            for (let k = 0; k < 3; k++) p[i * 3 + k] = v.getInt16(i * 9 + k * 2, true) / 30000
            nx[i] = v.getInt8(i * 9 + 6) / 127
            nz[i] = v.getInt8(i * 9 + 8) / 127
          }
          return { n, p, nz, nx }
        }),
    )
  }
  return cache.get(key)!
}

// rough boxes in body space, height runs 0 at the feet to 1 at the crown
const inRegion = (r: Region, x: number, y: number) => {
  const ax = Math.abs(x)
  switch (r) {
    case 'face':
      return y > 0.87
    case 'chest':
      return y > 0.7 && y < 0.82 && ax < 0.13
    case 'belly':
      return y > 0.53 && y < 0.69 && ax < 0.14
    case 'arms':
      return ax > 0.13 && y > 0.42 && y < 0.83
    case 'thighs':
      return y > 0.28 && y < 0.52 && ax < 0.14
  }
}

const hex = (c: string) => {
  const m = c.replace('#', '')
  return [0, 2, 4].map((i) => parseInt(m.slice(i, i + 2), 16))
}

const BINS = 12

export default function ParticleBody({
  sex = 'male',
  level = 1,
  regions = [],
  top = '#5fd4e6',
  bottom = '#ff7a45',
  hot = '#ffffff',
  spin = true,
  assemble = true,
  interactive = false,
  inset = 0,
  className,
}: {
  sex?: Sex
  level?: number
  regions?: Region[]
  top?: string
  bottom?: string
  hot?: string
  spin?: boolean
  assemble?: boolean
  interactive?: boolean
  // empty margin around the figure as a share of height, so pushed dots have room
  inset?: number
  className?: string
}) {
  const ref = useRef<HTMLCanvasElement>(null)
  // finger position in canvas pixels, plus tap ripples
  const touch = useRef({ x: 0, y: 0, on: false, ripples: [] as { x: number; y: number; t: number }[] })
  const state = useRef({ from: null as Float32Array | null, to: null as Cloud | null, cur: null as Float32Array | null, morph: 1, born: 0, regions: [] as Region[] })
  state.current.regions = regions

  useEffect(() => {
    let alive = true
    load(sex, Math.max(0, Math.min(3, level))).then((c) => {
      if (!alive) return
      const s = state.current
      s.from = s.cur ? s.cur.slice() : null
      s.to = c
      s.morph = s.from ? 0 : 1
      // own buffer while morphing so the cached cloud is never written to
      if (s.from) s.cur = new Float32Array(c.n * 3)
      if (!s.cur) {
        s.cur = new Float32Array(c.n * 3)
        // wait out the page slide so both don't fight for frames
        s.born = performance.now() + 250
      }
    })
    return () => {
      alive = false
    }
  }, [sex, level])

  useEffect(() => {
    const cv = ref.current!
    const ctx = cv.getContext('2d')!
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches
    const cTop = hex(top), cBot = hex(bottom), cHot = hex(hot)
    let raf = 0
    // scattered start positions for the assemble effect
    let scatter: Float32Array | null = null
    // screen space push away from the finger, x y and velocity per point
    let off: Float32Array | null = null
    let yawCur = 0
    const t0 = performance.now()
    let last = t0
    let drawn = 0
    // stop drawing when scrolled away or the app is in the background
    let seen = true
    const io = new IntersectionObserver(([en]) => {
      seen = en.isIntersecting
      if (seen && !raf) raf = requestAnimationFrame(frame)
    })
    io.observe(cv)
    // region flags only change when the regions or body change
    let hotOf: Uint8Array | null = null
    let hotKey = ''
    const frame = (now: number) => {
      if (!seen || document.hidden) {
        raf = 0
        return
      }
      raf = requestAnimationFrame(frame)
      const s = state.current
      const c = s.to
      if (!c || !s.cur) return
      // 30 fps is plenty for a slow spin, interactive gets every frame
      if (!interactive && now - drawn < 31) return
      drawn = now
      const dpr = Math.min(1.5, devicePixelRatio || 1)
      const W = cv.clientWidth, H = cv.clientHeight
      if (cv.width !== Math.round(W * dpr)) {
        cv.width = Math.round(W * dpr)
        cv.height = Math.round(H * dpr)
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      ctx.clearRect(0, 0, W, H)
      ctx.globalCompositeOperation = 'lighter'

      if (s.morph < 1) {
        s.morph = Math.min(1, s.morph + (interactive ? 0.035 : 0.07))
        const e = 1 - Math.pow(1 - s.morph, 3)
        for (let i = 0; i < c.n * 3; i++) s.cur[i] = s.from ? s.from[i] + (c.p[i] - s.from[i]) * e : c.p[i]
      } else if (s.cur !== c.p) s.cur = c.p

      if (!scatter) {
        scatter = new Float32Array(c.n * 3)
        // a soft round cloud around the chest that fits inside the canvas, so its edges never clip into a box
        const fit = Math.min(0.42, ((W / 2) / (H * (1 - inset * 2) * 0.94)) * 0.8)
        for (let i = 0; i < c.n; i++) {
          const u = Math.random() * Math.PI * 2, v = Math.acos(2 * Math.random() - 1)
          const r = fit * (0.15 + Math.cbrt(Math.random()) * 0.85)
          scatter[i * 3] = Math.sin(v) * Math.cos(u) * r
          scatter[i * 3 + 1] = 0.62 + Math.cos(v) * r
          scatter[i * 3 + 2] = Math.sin(v) * Math.sin(u) * r
        }
      }
      const age = assemble && !reduce ? (now - s.born) / 1600 : 2
      const t = (now - t0) / 1000
      const dt = Math.min(0.05, (now - last) / 1000)
      last = now
      const tc = touch.current
      const idle = spin && !reduce ? Math.sin(t * 0.35) * 0.4 : 0
      // turn a little toward the finger
      const want = interactive && tc.on ? (tc.x / W - 0.5) * 0.9 : idle
      yawCur += (want - yawCur) * Math.min(1, dt * 4)
      const yaw = yawCur
      const cy = Math.cos(yaw), sy = Math.sin(yaw)
      const FH = H * (1 - inset * 2)
      const scale = FH * 0.94
      const ox = W / 2, oy = H * inset + FH * 0.97
      const size = Math.max(1.1, FH / 330)
      const paths: Path2D[] = Array.from({ length: BINS * 2 }, () => new Path2D())
      const reg = s.regions
      const key = reg.join() + c.n
      if (!hotOf || key !== hotKey) {
        hotKey = key
        hotOf = new Uint8Array(c.n)
        if (reg.length) for (let i = 0; i < c.n; i++) hotOf[i] = reg.some((r) => inRegion(r, c.p[i * 3], c.p[i * 3 + 1])) ? 1 : 0
      }
      if (interactive && (!off || off.length !== c.n * 4)) off = new Float32Array(c.n * 4)
      const R = Math.max(60, W * 0.22)
      const R2 = R * R
      const damp = Math.pow(0.02, dt)
      const ripples = tc.ripples
      tc.ripples = tc.ripples.filter((r) => now - r.t < 900)
      for (let i = 0; i < c.n; i++) {
        let x = s.cur[i * 3], y = s.cur[i * 3 + 1], z = s.cur[i * 3 + 2]
        // each point lands at its own moment, bottom up
        const k = Math.min(1, Math.max(0, (age - y * 0.45 - (i % 7) * 0.02) * 1.6))
        if (k < 1) {
          const q = 1 - Math.pow(1 - k, 3)
          x = scatter[i * 3] + (x - scatter[i * 3]) * q
          y = scatter[i * 3 + 1] + (y - scatter[i * 3 + 1]) * q
          z = scatter[i * 3 + 2] + (z - scatter[i * 3 + 2]) * q
        }
        const rx = x * cy + z * sy
        const rz = -x * sy + z * cy
        const nzr = -c.nx[i] * sy + c.nz[i] * cy
        // brighter at the silhouette, dimmer where the surface faces us, hidden side faint
        const rim = 1 - Math.abs(nzr)
        let a = 0.16 + rim * 0.84
        if (nzr < -0.2 && rz < 0) a *= 0.45
        const h = hotOf[i]
        let px = ox + rx * scale, py = oy - y * scale
        let glow = 0
        if (off) {
          const j = i * 4
          let fx = 0, fy = 0
          if (tc.on) {
            const dx = px + off[j] - tc.x, dy = py + off[j + 1] - tc.y
            const d2 = dx * dx + dy * dy
            const d = d2 < R2 ? Math.sqrt(d2) || 1 : R
            if (d < R) {
              const f = (1 - d / R) ** 2 * 2600
              fx += (dx / d) * f
              fy += (dy / d) * f
            }
          }
          // resting dots with no force skip the spring math
          if (!fx && !fy && !ripples.length && off[j] * off[j] + off[j + 1] * off[j + 1] < 0.01 && off[j + 2] * off[j + 2] + off[j + 3] * off[j + 3] < 0.01) {
            off[j] = off[j + 1] = off[j + 2] = off[j + 3] = 0
          } else {
          for (const r of ripples) {
            // ring moving outward from the tap
            const age = (now - r.t) / 1000
            const dx = px - r.x, dy = py - r.y
            const d = Math.hypot(dx, dy) || 1
            const ring = age * 520
            const w = Math.max(0, 1 - Math.abs(d - ring) / 40) * (1 - age / 0.9)
            fx += (dx / d) * w * 9000
            fy += (dy / d) * w * 9000
          }
          // spring back home
          off[j + 2] = (off[j + 2] + (fx - off[j] * 60) * dt) * damp
          off[j + 3] = (off[j + 3] + (fy - off[j + 1] * 60) * dt) * damp
          off[j] += off[j + 2] * dt
          off[j + 1] += off[j + 3] * dt
          }
          px += off[j]
          py += off[j + 1]
          glow = Math.min(1, Math.hypot(off[j], off[j + 1]) / 26)
        }
        // soft twinkle
        const tw = reduce ? 1 : 0.86 + 0.14 * Math.sin(t * 1.6 + i * 1.7)
        const b2 = Math.min(BINS - 1, Math.floor(Math.min(1, a * tw + glow * 0.6) * BINS))
        paths[h * BINS + b2].rect(px, py, size * (1 + glow * 0.6), size * (1 + glow * 0.6))
      }
      // highlighted regions first, then the body with a top to bottom color shift
      for (let b = 0; b < BINS; b++) {
        ctx.fillStyle = `rgba(${cHot[0]},${cHot[1]},${cHot[2]},${Math.min(1, ((b + 0.5) / BINS) * 1.3)})`
        ctx.fill(paths[BINS + b])
      }
      const grad = (alpha: number) => {
        const g = ctx.createLinearGradient(0, oy - scale, 0, oy)
        g.addColorStop(0.05, `rgba(${cTop[0]},${cTop[1]},${cTop[2]},${alpha})`)
        g.addColorStop(0.55, `rgba(${(cTop[0] + cBot[0]) / 2 + 40},${(cTop[1] + cBot[1]) / 2 + 30},${(cTop[2] + cBot[2]) / 2 + 30},${alpha})`)
        g.addColorStop(1, `rgba(${cBot[0]},${cBot[1]},${cBot[2]},${alpha})`)
        return g
      }
      for (let b = 0; b < BINS; b++) {
        ctx.fillStyle = grad((b + 0.5) / BINS)
        ctx.fill(paths[b])
      }
      // faint light under the finger
      if (interactive && tc.on) {
        const g = ctx.createRadialGradient(tc.x, tc.y, 0, tc.x, tc.y, R)
        g.addColorStop(0, 'rgba(255,190,150,0.14)')
        g.addColorStop(1, 'rgba(255,190,150,0)')
        ctx.fillStyle = g
        ctx.fillRect(tc.x - R, tc.y - R, R * 2, R * 2)
      }
      // fade every edge to nothing so pushed dots never show a box
      if (inset > 0) {
        ctx.globalCompositeOperation = 'destination-in'
        ctx.save()
        ctx.translate(W / 2, H / 2)
        ctx.scale(W / 2, H / 2)
        const m = ctx.createRadialGradient(0, 0, 0.78, 0, 0, 1)
        m.addColorStop(0, '#000')
        m.addColorStop(1, 'rgba(0,0,0,0)')
        ctx.fillStyle = m
        ctx.fillRect(-1, -1, 2, 2)
        ctx.restore()
        ctx.globalCompositeOperation = 'source-over'
      }
      if (reduce && s.morph >= 1 && !interactive) {
        cancelAnimationFrame(raf)
        raf = 0
      }
    }
    raf = requestAnimationFrame(frame)
    const vis = () => !document.hidden && seen && !raf && (raf = requestAnimationFrame(frame))
    document.addEventListener('visibilitychange', vis)
    const at = (e: PointerEvent) => {
      const r = cv.getBoundingClientRect()
      touch.current.x = e.clientX - r.left
      touch.current.y = e.clientY - r.top
    }
    const down = (e: PointerEvent) => {
      at(e)
      touch.current.on = true
      touch.current.ripples.push({ x: touch.current.x, y: touch.current.y, t: performance.now() })
    }
    const move = (e: PointerEvent) => {
      at(e)
      if (e.pointerType === 'mouse') touch.current.on = true
    }
    const up = () => {
      touch.current.on = false
    }
    if (interactive) {
      cv.addEventListener('pointerdown', down)
      cv.addEventListener('pointermove', move)
      cv.addEventListener('pointerup', up)
      cv.addEventListener('pointercancel', up)
      cv.addEventListener('pointerleave', up)
    }
    return () => {
      cancelAnimationFrame(raf)
      io.disconnect()
      document.removeEventListener('visibilitychange', vis)
      cv.removeEventListener('pointerdown', down)
      cv.removeEventListener('pointermove', move)
      cv.removeEventListener('pointerup', up)
      cv.removeEventListener('pointercancel', up)
      cv.removeEventListener('pointerleave', up)
    }
  }, [top, bottom, hot, spin, assemble, interactive, inset])

  return (
    <canvas
      ref={ref}
      className={className}
      style={{ width: '100%', height: '100%', display: 'block', touchAction: interactive ? 'none' : undefined, cursor: interactive ? 'crosshair' : undefined }}
      aria-hidden
    />
  )
}
