import type { WeightEntry } from '../db/types'
import { DAY } from './date'

export interface TrendPoint {
  at: number
  lbs: number
  trend: number
}

// exponential moving average, 10% per day, so one salty dinner doesn't move the line much
export function weightTrend(entries: WeightEntry[], alpha = 0.1): TrendPoint[] {
  const sorted = [...entries].sort((a, b) => a.at - b.at)
  const out: TrendPoint[] = []
  for (const e of sorted) {
    const prev = out[out.length - 1]
    if (!prev) {
      out.push({ at: e.at, lbs: e.lbs, trend: e.lbs })
      continue
    }
    const days = Math.max(1, (e.at - prev.at) / DAY)
    const k = 1 - Math.pow(1 - alpha, days)
    out.push({ at: e.at, lbs: e.lbs, trend: prev.trend + k * (e.lbs - prev.trend) })
  }
  return out
}

// trend value at or before a time
export const trendAt = (pts: TrendPoint[], t: number) => {
  let v: number | null = null
  for (const p of pts) if (p.at <= t) v = p.trend
  return v
}
