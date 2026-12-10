import Dexie, { type Table } from 'dexie'
import type { FoodEntry, Measurement, Photo, Routine, Session, WaterDay, WeightEntry } from './types'

export interface Snapshot {
  id: string
  at: number
  kept: boolean
  auto: boolean
  size: number
  counts: { food: number; weights: number; sessions: number }
  data: string
}

export interface ChatMsg {
  role: 'user' | 'coach'
  text: string
  images?: { data: string; mime: string }[]
  at: number
  error?: boolean
  // data passed back and forth for lookups, not shown
  hidden?: boolean
}

export interface Chat {
  id: string
  title: string
  createdAt: number
  updatedAt: number
  messages: ChatMsg[]
}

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
  measures!: Table<Measurement, string>
  photos!: Table<Photo, string>
  snapshots!: Table<Snapshot, string>
  chats!: Table<Chat, string>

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
    this.version(3).stores({
      measures: 'id, date, at',
      photos: 'id, date, at',
    })
    this.version(4).stores({
      snapshots: 'id, at',
    })
    this.version(5).stores({
      chats: 'id, updatedAt',
    })
  }
}

export const db = new FitDB()

export const uid = () =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : Math.random().toString(36).slice(2) + Date.now().toString(36)
