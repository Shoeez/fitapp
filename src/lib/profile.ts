import { chime, haptic } from './reward'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, uid } from '../db/db'
import type { FoodEntry, Profile } from '../db/types'
import { dayKey } from './date'
import { targets, type Targets } from './plan'

export const useProfile = () => {
  const row = useLiveQuery(() => db.kv.get('profile').then((r) => r ?? null), [])
  if (row === undefined) return undefined
  return (row?.value as Profile | undefined) ?? null
}

export const saveProfile = (p: Profile) => db.kv.put({ key: 'profile', value: p })

export const useCurrentWeight = (p: Profile | null | undefined) => {
  const last = useLiveQuery(() => db.weights.orderBy('at').last(), [])
  return last?.lbs ?? p?.startWeightLbs ?? null
}

export const useTargets = (): { profile: Profile | null | undefined; weight: number | null; t: Targets | null } => {
  const profile = useProfile()
  const weight = useCurrentWeight(profile)
  return { profile, weight, t: profile && weight ? targets(profile, weight) : null }
}

export interface Totals {
  kcal: number
  protein: number
  carbs: number
  fat: number
}

export const totals = (list: FoodEntry[]): Totals =>
  list.reduce(
    (a, f) => ({
      kcal: a.kcal + f.kcal * f.servings,
      protein: a.protein + f.protein * f.servings,
      carbs: a.carbs + f.carbs * f.servings,
      fat: a.fat + f.fat * f.servings,
    }),
    { kcal: 0, protein: 0, carbs: 0, fat: 0 },
  )

export const useDayFood = (date = dayKey()) => useLiveQuery(() => db.food.where('date').equals(date).sortBy('at'), [date])

export const addFood = (e: Omit<FoodEntry, 'id' | 'at'>) => {
  // small tap and pop so logging feels done
  haptic()
  chime('set')
  return db.food.add({ ...e, id: uid(), at: Date.now() })
}

// recent distinct foods for quick re-logging
export const recentFoods = async (limit = 12) => {
  const all = await db.food.orderBy('at').reverse().limit(200).toArray()
  const seen = new Set<string>()
  const out: FoodEntry[] = []
  for (const f of all) {
    const k = `${f.name}|${f.serving}`
    if (seen.has(k)) continue
    seen.add(k)
    out.push(f)
    if (out.length >= limit) break
  }
  return out
}
