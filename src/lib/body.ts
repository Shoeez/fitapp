import type { FoodEntry, Measurement, MeasureKey, Sex } from '../db/types'
import { DAY, dayKey } from './date'
import type { TrendPoint } from './trend'

export const MEASURES: { id: MeasureKey; label: string; hint: string }[] = [
  { id: 'waist', label: 'Waist', hint: 'At the belly button, relaxed, after breathing out' },
  { id: 'hips', label: 'Hips', hint: 'Widest point around the seat' },
  { id: 'neck', label: 'Neck', hint: 'Just below the Adam’s apple' },
  { id: 'chest', label: 'Chest', hint: 'Across the nipples, arms down' },
]

// latest value of each measurement plus the first one on record
export const measureSummary = (list: Measurement[]) => {
  const sorted = [...list].sort((a, b) => a.at - b.at)
  const out = {} as Record<MeasureKey, { first: number; last: number; at: number } | undefined>
  for (const m of MEASURES) {
    const has = sorted.filter((x) => x[m.id] != null)
    if (has.length) out[m.id] = { first: has[0][m.id]!, last: has[has.length - 1][m.id]!, at: has[has.length - 1].at }
  }
  return out
}

// US Navy tape method, cm in, percent out
export const navyBodyFat = (sex: Sex, heightCm: number, waist?: number, neck?: number, hips?: number) => {
  if (!waist || !neck || waist <= neck) return null
  const lg = Math.log10
  if (sex === 'male') return 495 / (1.0324 - 0.19077 * lg(waist - neck) + 0.15456 * lg(heightCm)) - 450
  if (!hips) return null
  return 495 / (1.29579 - 0.35004 * lg(waist + hips - neck) + 0.221 * lg(heightCm)) - 450
}

// what you actually burn, from what you ate and how the trend moved
// 3500 kcal per lb is rough but the error shrinks as the window grows
export const adaptiveBurn = (food: FoodEntry[], trend: TrendPoint[], days = 21) => {
  const now = Date.now()
  const keys = Array.from({ length: days }, (_, i) => dayKey(now - (i + 1) * DAY))
  const byDay = new Map<string, number>()
  for (const f of food) if (keys.includes(f.date)) byDay.set(f.date, (byDay.get(f.date) ?? 0) + f.kcal * (f.servings ?? 1))
  const logged = [...byDay.values()].filter((k) => k > 600)
  const pts = trend.filter((p) => p.at >= now - (days + 1) * DAY)
  if (logged.length < 7 || pts.length < 3) return { kcal: null, logged: logged.length, needed: 7 }
  const span = (pts[pts.length - 1].at - pts[0].at) / DAY
  if (span < 6) return { kcal: null, logged: logged.length, needed: 7 }
  const intake = logged.reduce((n, k) => n + k, 0) / logged.length
  const lbsPerDay = (pts[pts.length - 1].trend - pts[0].trend) / span
  const kcal = Math.round((intake - lbsPerDay * 3500) / 10) * 10
  return { kcal, intake: Math.round(intake), logged: logged.length, needed: 7, confidence: Math.min(1, logged.length / days) }
}

// shrink a camera photo so a year of them fits comfortably on the phone
export const shrinkPhoto = async (file: File, max = 900): Promise<Blob> => {
  const bmp = await createImageBitmap(file)
  const k = Math.min(1, max / Math.max(bmp.width, bmp.height))
  const c = document.createElement('canvas')
  c.width = Math.round(bmp.width * k)
  c.height = Math.round(bmp.height * k)
  c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height)
  bmp.close()
  return new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error('Could not read photo'))), 'image/jpeg', 0.82))
}
