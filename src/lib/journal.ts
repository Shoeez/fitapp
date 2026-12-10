import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../db/db'
import { lbsToKg } from './plan'

export type Day = { sleep?: number; energy?: number; mood?: number; steps?: number; active?: number; restingHr?: number }
type Book = Record<string, Day>

const KEY = 'journal'
export const loadJournal = async (): Promise<Book> => ((await db.kv.get(KEY))?.value as Book | undefined) ?? {}
export const useJournal = () => useLiveQuery(loadJournal, [])
export const saveDay = async (date: string, patch: Partial<Day>) => {
  const b = await loadJournal()
  await db.kv.put({ key: KEY, value: { ...b, [date]: { ...b[date], ...patch } } })
}

// walking burns roughly half a kcal per kg per 1000 steps
export const stepsKcal = (steps: number, lbs: number) => Math.round((steps / 1000) * lbsToKg(lbs) * 0.5)
