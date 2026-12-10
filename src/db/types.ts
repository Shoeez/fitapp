export type Category =
  | 'chest'
  | 'back'
  | 'shoulders'
  | 'arms'
  | 'legs'
  | 'core'
  | 'fullbody'
  | 'cardio'
  | 'mobility'

export type ExerciseKind = 'reps' | 'time' | 'cardio'

export interface Exercise {
  id: string
  name: string
  category: Category
  level: string
  equipment: string
  primary: string[]
  secondary: string[]
  instructions: string[]
  images: string[]
  sets: number
  reps: string
  rest: number
  mistakes: string[]
  kind: ExerciseKind
}

export interface RoutineItem {
  exerciseId: string
  sets: number
  reps: string
  rest: number
}

export interface Routine {
  id: string
  name: string
  days: number[] // 0 = Sunday
  items: RoutineItem[]
  order: number
  createdAt: number
  updatedAt: number
}

export interface SetLog {
  weight: number | null // lbs
  reps: number | null // reps or seconds or minutes depending on kind
  done: boolean
  warmup?: boolean
}

export interface SessionExercise {
  exerciseId: string
  rest: number
  target: string
  sets: SetLog[]
}

export interface Session {
  id: string
  routineId: string | null
  name: string
  status: 'active' | 'done'
  startedAt: number
  endedAt: number | null
  exercises: SessionExercise[]
  restEndsAt: number | null
  restTotal?: number
}

export interface WaterDay {
  date: string // YYYY-MM-DD
  ml: number
}

export interface WeightEntry {
  id: string
  date: string
  lbs: number
  at: number
}

export type MeasureKey = 'waist' | 'hips' | 'neck' | 'chest'

// tape measurements in cm, any subset per day
export interface Measurement {
  id: string
  date: string
  at: number
  waist?: number
  hips?: number
  neck?: number
  chest?: number
}

export interface Photo {
  id: string
  date: string
  at: number
  blob: Blob
  lbs?: number
}

export type Sex = 'male' | 'female'
export type MealType = 'breakfast' | 'lunch' | 'dinner' | 'snack'
export type Equipment = 'gym' | 'dumbbells' | 'bodyweight'

export interface Profile {
  sex: Sex
  age: number
  heightCm: number
  startWeightLbs: number
  goalWeightLbs: number
  activity: number // multiplier, 1.2 to 1.725
  paceLbs: number // target loss per week
  focus: string[]
  habits: string[]
  equipment: Equipment
  // what they want to keep while losing, like skin or muscle, plus anything typed in
  protect?: string[]
  // daily burn measured from logs and trend, replaces the formula once chosen
  tdeeOverride?: number
  // what usually gets in the way, picked in onboarding
  obstacles?: string[]
  // training answers from onboarding
  level?: 'new' | 'some' | 'lots'
  sessionLength?: 'short' | 'medium' | 'long'
  avoid?: string[]
  createdAt: number
}

export interface FoodEntry {
  id: string
  date: string
  meal: MealType
  name: string
  serving: string
  servings: number
  kcal: number // per serving
  protein: number
  carbs: number
  fat: number
  at: number
}

export interface Settings {
  name: string
  heightCm: number | null
  weeklyGoal: number
  waterGoalMl: number
  glassMl: number
  lastBackupAt: number | null
  installHintDismissed: boolean
}

export const DEFAULT_SETTINGS: Settings = {
  name: '',
  heightCm: null,
  weeklyGoal: 3,
  waterGoalMl: 2500,
  glassMl: 250,
  lastBackupAt: null,
  installHintDismissed: false,
}
