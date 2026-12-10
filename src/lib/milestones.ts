import { db } from '../db/db'
import type { Profile } from '../db/types'
import { addDays, dayKey } from './date'
import { targets } from './plan'
import { weightTrend } from './trend'
import { celebrate, type Moment } from './reward'

const STREAKS = [3, 7, 14, 30, 60, 100, 200, 365]
const WORKOUTS = [1, 5, 10, 25, 50, 100, 200]
const WEIGH = [7, 30, 100]

const streakNow = async () => {
  const from = dayKey(addDays(new Date(), -400))
  const days = new Set((await db.food.where('date').aboveOrEqual(from).toArray()).map((f) => f.date))
  let n = 0
  for (let i = days.has(dayKey()) ? 0 : 1; days.has(dayKey(addDays(new Date(), -i))); i++) n++
  return n
}

// everything earned so far, as id and the moment to show
const earned = async (): Promise<[string, Moment][]> => {
  const profile = (await db.kv.get('profile'))?.value as Profile | undefined
  if (!profile) return []
  const out: [string, Moment][] = []
  const streak = await streakNow()
  for (const s of STREAKS) if (streak >= s) out.push([`streak-${s}`, { icon: 'flame', title: `${s} day streak`, sub: s >= 30 ? 'This is a habit now. Most people never get here.' : s >= 7 ? 'A full week of logging. This is where results start showing.' : 'Three days in a row. Keep the chain going.' }])
  const workouts = await db.sessions.where('status').equals('done').count()
  for (const w of WORKOUTS) if (workouts >= w) out.push([`workouts-${w}`, { icon: 'dumbbell', title: w === 1 ? 'First workout done' : `${w} workouts`, sub: w === 1 ? 'The hardest one is behind you.' : 'Every one of these kept your muscle while you lose fat.' }])
  const weights = await db.weights.orderBy('date').toArray()
  for (const w of WEIGH) if (weights.length >= w) out.push([`weighins-${w}`, { icon: 'scale', title: `${w} weigh-ins`, sub: 'More data means a truer trend.' }])
  const tr = weightTrend(weights)
  if (tr.length) {
    const lost = profile.startWeightLbs - tr[tr.length - 1].trend
    for (let l = 5; l <= lost; l += 5) out.push([`lost-${l}`, { icon: 'trophy', title: `${l} lbs down`, sub: l >= 20 ? 'That is a different body. Take a progress photo.' : 'That is real, measured on your trend, not a lucky day.' }])
    const goalLost = profile.startWeightLbs - profile.goalWeightLbs
    if (goalLost > 0 && lost >= goalLost / 2) out.push(['half-way', { icon: 'star', title: 'Halfway to your goal', sub: `${Math.round(lost)} of ${Math.round(goalLost)} lbs gone.` }])
    if (goalLost > 0 && lost >= goalLost) out.push(['goal', { icon: 'trophy', title: 'Goal reached', sub: 'You did it. Time to set the next one or switch to maintaining.' }])
  }
  // protein goal today, small and once a day
  const today = dayKey()
  const food = await db.food.where('date').equals(today).toArray()
  const lastW = weights[weights.length - 1]?.lbs ?? profile.startWeightLbs
  const t = targets(profile, lastW)
  const protein = food.reduce((a, f) => a + f.protein * f.servings, 0)
  if (protein >= t.protein) out.push([`protein-${today}`, { icon: 'star', title: 'Protein goal hit', sub: `${Math.round(protein)} g today`, small: true }])
  const water = (await db.water.get(today))?.ml ?? 0
  const settings = (await db.kv.get('settings'))?.value as { waterGoalMl?: number } | undefined
  if (settings?.waterGoalMl && water >= settings.waterGoalMl) out.push([`water-${today}`, { icon: 'drop', title: 'Water goal hit', small: true }])
  return out
}

let running = false
// shows anything new, the first run only records what was already earned
export const checkMilestones = async () => {
  if (running) return
  running = true
  try {
    const row = await db.kv.get('milestones')
    const seen = new Set((row?.value as string[] | undefined) ?? [])
    if (!(await db.kv.get('profile'))) return
    const all = await earned()
    const fresh = all.filter(([id]) => !seen.has(id))
    if (!row) {
      // first run after onboarding, start the record without a flood of popups
      await db.kv.put({ key: 'milestones', value: all.map(([id]) => id) })
      return
    }
    if (!fresh.length) return
    await db.kv.put({ key: 'milestones', value: [...seen, ...fresh.map(([id]) => id)] })
    // biggest first, one at a time
    const big = fresh.filter(([, m]) => !m.small)
    const show = big.length ? big[big.length - 1][1] : fresh[0][1]
    celebrate(show)
  } finally {
    running = false
  }
}

// short label for a stored milestone id, daily ones are left out
export const trophyOf = (id: string): { title: string; icon: Moment['icon']; order: number } | null => {
  const [k, v] = id.split(/-(.+)/)
  const n = Number(v)
  if (k === 'streak') return { title: `${n} day streak`, icon: 'flame', order: 100 + n }
  if (k === 'workouts') return { title: n === 1 ? 'First workout' : `${n} workouts`, icon: 'dumbbell', order: 200 + n }
  if (k === 'weighins') return { title: `${n} weigh-ins`, icon: 'scale', order: 300 + n }
  if (k === 'lost') return { title: `${n} lbs down`, icon: 'trophy', order: 400 + n }
  if (id === 'half-way') return { title: 'Halfway there', icon: 'star', order: 900 }
  if (id === 'goal') return { title: 'Goal reached', icon: 'trophy', order: 1000 }
  return null
}

// the next few to aim for, so the shelf never looks finished
export const nextTrophies = (have: Set<string>) =>
  [...STREAKS.map((n) => `streak-${n}`), ...WORKOUTS.map((n) => `workouts-${n}`), ...[5, 10, 15, 20, 30, 40, 50].map((n) => `lost-${n}`)]
    .filter((id) => !have.has(id))
    .reduce<string[]>((acc, id) => (acc.some((x) => x.split('-')[0] === id.split('-')[0]) ? acc : [...acc, id]), [])
