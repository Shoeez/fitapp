import { db, uid } from '../db/db'
import type { FoodEntry, MealType } from '../db/types'
import { chime, haptic } from './reward'

export type SavedMeal = { id: string; name: string; items: Omit<FoodEntry, 'id' | 'date' | 'meal' | 'at'>[]; usedAt: number }

export const loadMeals = async () => (((await db.kv.get('savedMeals'))?.value as SavedMeal[] | undefined) ?? []).sort((a, b) => b.usedAt - a.usedAt)

export const saveMeal = async (name: string, list: FoodEntry[]) => {
  const all = await loadMeals()
  const items = list.map(({ name, serving, servings, kcal, protein, carbs, fat }) => ({ name, serving, servings, kcal, protein, carbs, fat }))
  await db.kv.put({ key: 'savedMeals', value: [{ id: uid(), name, items, usedAt: Date.now() }, ...all] })
}

export const removeMeal = async (id: string) => db.kv.put({ key: 'savedMeals', value: (await loadMeals()).filter((m) => m.id !== id) })

export const logMeal = async (m: SavedMeal, date: string, meal: MealType) => {
  haptic()
  chime('set')
  const now = Date.now()
  await db.food.bulkAdd(m.items.map((x, i) => ({ ...x, id: uid(), date, meal, at: now + i })))
  await db.kv.put({ key: 'savedMeals', value: (await loadMeals()).map((x) => (x.id === m.id ? { ...x, usedAt: now } : x)) })
}

export const mealKcal = (m: SavedMeal) => Math.round(m.items.reduce((a, x) => a + x.kcal * x.servings, 0))
