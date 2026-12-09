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
  className?: string
}) {
  const ref = useRef<HTMLCanvasElement>(null)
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
      if (!s.cur) {
        s.cur = new Float32Array(c.n * 3)
        s.born = performance.now()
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
    const t0 = performance.now()
    const frame = (now: number) => {
      raf = requestAnimationFrame(frame)
      const s = state.current
      const c = s.to
      if (!c || !s.cur) return
      const dpr = Math.min(2, devicePixelRatio || 1)
      const W = cv.clientWidth, H = cv.clientHeight
      if (cv.width !== Math.round(W * dpr)) {
        cv.width = Math.round(W * dpr)
        cv.height = Math.round(H * dpr)
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      ctx.clearRect(0, 0, W, H)
      ctx.globalCompositeOperation = 'lighter'

      if (s.morph < 1) s.morph = Math.min(1, s.morph + 0.035)
      const e = s.morph < 1 ? 1 - Math.pow(1 - s.morph, 3) : 1
      for (let i = 0; i < c.n * 3; i++) s.cur[i] = s.from && e < 1 ? s.from[i] + (c.p[i] - s.from[i]) * e : c.p[i]

      if (!scatter) {
        scatter = new Float32Array(c.n * 3)
        for (let i = 0; i < c.n; i++) {
          const a = Math.random() * Math.PI * 2, r = 0.35 + Math.random() * 0.5
          scatter[i * 3] = Math.cos(a) * r
          scatter[i * 3 + 1] = 0.5 + (Math.random() - 0.5) * 1.1
          scatter[i * 3 + 2] = Math.sin(a) * r
        }
      }
      const age = assemble && !reduce ? (now - s.born) / 1600 : 2
      const t = (now - t0) / 1000
      const yaw = spin && !reduce ? Math.sin(t * 0.35) * 0.4 : 0
      const cy = Math.cos(yaw), sy = Math.sin(yaw)
      const scale = H * 0.94
      const ox = W / 2, oy = H * 0.97
      const size = Math.max(1.1, H / 330)
      const paths: Path2D[] = Array.from({ length: BINS * 2 }, () => new Path2D())
      const reg = s.regions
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
        const b = Math.min(BINS - 1, Math.floor(a * BINS))
        const h = reg.length && reg.some((r) => inRegion(r, s.cur![i * 3], s.cur![i * 3 + 1])) ? 1 : 0
        const px = ox + rx * scale, py = oy - y * scale
        paths[h * BINS + b].rect(px, py, size, size)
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
      if (reduce && s.morph >= 1) cancelAnimationFrame(raf)
    }
    raf = requestAnimationFrame(frame)
    return () => cancelAnimationFrame(raf)
  }, [top, bottom, hot, spin, assemble])

  return <canvas ref={ref} className={className} style={{ width: '100%', height: '100%', display: 'block' }} aria-hidden />
}
