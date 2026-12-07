import { db, uid } from './db'
import { getExercise } from './exercises'
import type { Routine, RoutineItem } from './types'

const item = (exerciseId: string, sets?: number, reps?: string): RoutineItem => {
  const e = getExercise(exerciseId)
  if (!e) throw new Error(`unknown exercise ${exerciseId}`)
  return { exerciseId, sets: sets ?? e.sets, reps: reps ?? e.reps, rest: e.rest }
}

// beginner full-body split, dumbbell and bodyweight friendly
const starter = (): Omit<Routine, 'id' | 'createdAt' | 'updatedAt'>[] => [
  {
    name: 'Full Body A',
    days: [1, 5],
    order: 0,
    items: [
      item('goblet-squat', 3, '10'),
      item('dumbbell-bench-press', 3, '10'),
      item('one-arm-dumbbell-row', 3, '10'),
      item('butt-lift-bridge', 3, '12'),
      item('plank', 3, '30s'),
    ],
  },
  {
    name: 'Full Body B',
    days: [3],
    order: 1,
    items: [
      item('dumbbell-lunges', 3, '8 each'),
      item('pushups', 3, '8-12'),
      item('dumbbell-shoulder-press', 3, '10'),
      item('stiff-legged-dumbbell-deadlift', 3, '10'),
      item('dead-bug', 3, '8 each'),
    ],
  },
  {
    name: 'Mobility Reset',
    days: [6],
    order: 2,
    items: [
      item('cat-stretch'),
      item('worlds-greatest-stretch'),
      item('kneeling-hip-flexor'),
      item('hamstring-stretch'),
      item('childs-pose'),
    ],
  },
]

export const seedIfEmpty = async () => {
  const seeded = await db.kv.get('seeded')
  if (seeded) return
  const now = Date.now()
  await db.transaction('rw', db.routines, db.kv, async () => {
    for (const r of starter()) await db.routines.add({ ...r, id: uid(), createdAt: now, updatedAt: now })
    await db.kv.put({ key: 'seeded', value: true })
  })
}
