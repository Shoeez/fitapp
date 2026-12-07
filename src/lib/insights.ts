import type { Profile } from '../db/types'
import type { Targets } from './plan'
import type { Totals } from './profile'

export interface Insight {
  title: string
  body: string
  action?: { label: string; sub: string; to: string }
}

// simple rules, these run on the phone and never leave it
export const todayInsight = ({
  p,
  t,
  tot,
  waterMl,
  hour,
  daysSinceWorkout,
  weightChange,
}: {
  p: Profile
  t: Targets
  tot: Totals
  waterMl: number
  hour: number
  daysSinceWorkout: number | null
  weightChange: number | null
}): Insight => {
  if (tot.kcal === 0 && hour >= 10)
    return {
      title: 'Nothing logged yet today.',
      body: p.habits.includes('eggs') ? 'Eggs are a great start. Two eggs are about 145 calories and 12 g of protein.' : 'Logging as you eat is the habit that predicts weight loss best.',
      action: { label: 'Log breakfast', sub: 'Takes about 10 seconds', to: '/food' },
    }
  if (tot.kcal > t.kcal + 150)
    return {
      title: `You’re ${Math.round(tot.kcal - t.kcal)} calories over today.`,
      body: 'One day doesn’t undo a week. A 20 minute walk burns roughly 100 calories, and tomorrow is a fresh start.',
      action: { label: 'Go for a walk', sub: 'Light movement helps more than skipping meals', to: '/train' },
    }
  if (hour >= 15 && tot.protein < t.protein * 0.5)
    return {
      title: 'Protein is running low.',
      body: `You’re at ${Math.round(tot.protein)} of ${t.protein} g. Protein keeps you full and protects muscle while you lose fat. Chicken, Greek yogurt, eggs or tuna are easy wins.`,
      action: { label: 'Add a protein meal', sub: 'Aim for 30 g at dinner', to: '/food' },
    }
  if (hour >= 14 && waterMl < t.waterMl * 0.4)
    return {
      title: 'You’re behind on water.',
      body: 'Thirst is easy to mistake for hunger. A glass before each meal also helps you eat a little less.',
      action: { label: 'Log a glass', sub: `${Math.round((t.waterMl - waterMl) / 250)} glasses to go`, to: '/food' },
    }
  if (daysSinceWorkout !== null && daysSinceWorkout >= 4)
    return {
      title: `${daysSinceWorkout} days since your last workout.`,
      body: 'Consistency beats intensity. Even a short session keeps the habit alive.',
      action: { label: 'Start a workout', sub: 'Pick any routine', to: '/train' },
    }
  if (weightChange !== null && weightChange <= -1)
    return {
      title: 'Your weight is trending down.',
      body: `You’re ${Math.abs(weightChange).toFixed(1)} lbs down since you started. Keep the routine steady and the trend will follow.`,
      action: { label: 'Log today’s weight', sub: 'Same time each morning works best', to: '/progress' },
    }
  return {
    title: 'You’re on track today.',
    body: `${Math.max(0, Math.round(t.kcal - tot.kcal))} calories left. A high protein dinner with vegetables keeps you full on fewer calories.`,
    action: { label: 'Plan dinner', sub: 'Log it ahead of time', to: '/food' },
  }
}

// 0 to 100, how well today is going against the plan
export const dayScore = ({ t, tot, waterMl, trained, hour }: { t: Targets; tot: Totals; waterMl: number; trained: boolean; hour: number }) => {
  const dayFrac = Math.min(1, Math.max(0.2, (hour - 6) / 15))
  const kcalOk = tot.kcal === 0 ? 0.4 : tot.kcal <= t.kcal ? 1 : Math.max(0, 1 - (tot.kcal - t.kcal) / 600)
  const protein = Math.min(1, tot.protein / (t.protein * dayFrac))
  const water = Math.min(1, waterMl / (t.waterMl * dayFrac))
  return Math.round(kcalOk * 40 + protein * 25 + water * 20 + (trained ? 15 : 7))
}
