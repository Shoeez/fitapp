import Dexie, { type Table } from 'dexie'
import type { FoodEntry, Routine, Session, WaterDay, WeightEntry } from './types'

export interface KV {
  key: string
  value: unknown
}

class FitDB extends Dexie {
  routines!: Table<Routine, string>
  sessions!: Table<Session, string>
  water!: Table<WaterDay, string>
  weights!: Table<WeightEntry, string>
  kv!: Table<KV, string>
  food!: Table<FoodEntry, string>

  constructor() {
    super('fitapp')
    this.version(1).stores({
      routines: 'id, order',
      sessions: 'id, status, startedAt, routineId',
      water: 'date',
      weights: 'id, date, at',
      kv: 'key',
    })
    this.version(2).stores({
      food: 'id, date, at, name',
    })
  }
}

export const db = new FitDB()

export const uid = () =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : Math.random().toString(36).slice(2) + Date.now().toString(36)
