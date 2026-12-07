import raw from '../data/exercises.json'
import type { Category, Exercise } from './types'

export const EXERCISES = raw as Exercise[]
const byId = new Map(EXERCISES.map((e) => [e.id, e]))

export const getExercise = (id: string) => byId.get(id)

export const CATEGORIES: { id: Category; label: string }[] = [
  { id: 'chest', label: 'Chest' },
  { id: 'back', label: 'Back' },
  { id: 'shoulders', label: 'Shoulders' },
  { id: 'arms', label: 'Arms' },
  { id: 'legs', label: 'Legs' },
  { id: 'core', label: 'Core' },
  { id: 'fullbody', label: 'Full body' },
  { id: 'cardio', label: 'Cardio' },
  { id: 'mobility', label: 'Mobility' },
]

export const categoryLabel = (c: Category) => CATEGORIES.find((x) => x.id === c)?.label ?? c

export const imageUrl = (path: string) => import.meta.env.BASE_URL + path

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)
export const muscleLabel = (m: string) => cap(m)
