import type { Profile } from '../db/types'

export const lbsToKg = (lbs: number) => lbs * 0.45359237

export const ACTIVITY = [
  { value: 1.2, label: 'Mostly sitting', sub: 'Desk job, little walking' },
  { value: 1.375, label: 'Lightly active', sub: 'On your feet some of the day' },
  { value: 1.55, label: 'Active', sub: 'Regular walking or a physical job' },
  { value: 1.725, label: 'Very active', sub: 'Hard training most days' },
]

export const PACES = [
  { value: 0.25, label: 'Gentle', sub: '0.25 lb a week' },
  { value: 0.5, label: 'Steady', sub: '0.5 lb a week' },
  { value: 1, label: 'Recommended', sub: '1 lb a week' },
  { value: 1.5, label: 'Faster', sub: '1.5 lbs a week' },
]

// Mifflin-St Jeor
export const bmr = (p: Profile, weightLbs: number) =>
  10 * lbsToKg(weightLbs) + 6.25 * p.heightCm - 5 * p.age + (p.sex === 'male' ? 5 : -161)

export interface Targets {
  kcal: number
  protein: number
  carbs: number
  fat: number
  tdee: number
  deficit: number
  floored: boolean
  waterMl: number
}

export const targets = (p: Profile, weightLbs: number): Targets => {
  const tdee = p.tdeeOverride ?? bmr(p, weightLbs) * p.activity
  const losing = weightLbs > p.goalWeightLbs
  const want = losing ? tdee - p.paceLbs * 500 : tdee
  // never plan below a safe minimum
  const floor = p.sex === 'male' ? 1500 : 1200
  const kcal = Math.round(Math.max(want, floor) / 10) * 10
  // protein by goal weight keeps muscle while losing fat, a bit more when protecting skin or muscle
  const guard = p.protect?.some((x) => x === 'skin' || x === 'muscle')
  const protein = Math.round(Math.min(p.goalWeightLbs, weightLbs) * (guard ? 1 : 0.8))
  const fat = Math.round((kcal * 0.28) / 9)
  const carbs = Math.max(50, Math.round((kcal - protein * 4 - fat * 9) / 4))
  const waterMl = Math.round((lbsToKg(weightLbs) * 33) / 250) * 250
  return { kcal, protein, carbs, fat, tdee: Math.round(tdee), deficit: Math.round(tdee - kcal), floored: want < floor, waterMl: Math.min(4000, Math.max(2000, waterMl)) }
}

export const weeksToGoal = (p: Profile, weightLbs: number, deficit: number) => {
  const toLose = weightLbs - p.goalWeightLbs
  if (toLose <= 0 || deficit <= 0) return 0
  return Math.ceil(toLose / ((deficit * 7) / 3500))
}

export const bmi = (heightCm: number, weightLbs: number) => lbsToKg(weightLbs) / (heightCm / 100) ** 2

// rough MET estimate for logged workouts
export const workoutKcal = (minutes: number, weightLbs: number, met = 5) => Math.round(((met * 3.5 * lbsToKg(weightLbs)) / 200) * minutes)
