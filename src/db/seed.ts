import { db, uid } from './db'
import { getExercise } from './exercises'
import type { Equipment, Routine, RoutineItem } from './types'

const item = (exerciseId: string, sets?: number, reps?: string): RoutineItem => {
  const e = getExercise(exerciseId)
  if (!e) throw new Error(`unknown exercise ${exerciseId}`)
  return { exerciseId, sets: sets ?? e.sets, reps: reps ?? e.reps, rest: e.rest }
}

type Plan = Omit<Routine, 'id' | 'createdAt' | 'updatedAt'>[]

const mobility = (order: number): Plan[number] => ({
  name: 'Mobility Reset',
  days: [0],
  order,
  items: [item('cat-stretch'), item('worlds-greatest-stretch'), item('kneeling-hip-flexor'), item('hamstring-stretch'), item('childs-pose')],
})

// full body twice a week plus cardio, built around the equipment you have
export const routinesFor = (equipment: Equipment = 'dumbbells'): Plan => {
  if (equipment === 'gym')
    return [
      { name: 'Full Body A', days: [1, 5], order: 0, items: [item('leg-press', 3, '10'), item('wide-grip-lat-pulldown', 3, '10'), item('dumbbell-bench-press', 3, '10'), item('seated-cable-rows', 3, '12'), item('plank', 3, '30s')] },
      { name: 'Full Body B', days: [3], order: 1, items: [item('goblet-squat', 3, '10'), item('romanian-deadlift', 3, '10'), item('incline-dumbbell-press', 3, '10'), item('one-arm-dumbbell-row', 3, '10'), item('dead-bug', 3, '8 each')] },
      { name: 'Cardio Burn', days: [2, 6], order: 2, items: [item('walking-treadmill', 1, '25 min'), item('rowing-stationary', 1, '10 min')] },
      mobility(3),
    ]
  if (equipment === 'bodyweight')
    return [
      { name: 'Full Body A', days: [1, 5], order: 0, items: [item('bodyweight-squat', 3, '15'), item('pushups', 3, '8-12'), item('superman', 3, '12'), item('butt-lift-bridge', 3, '15'), item('plank', 3, '30s')] },
      { name: 'Full Body B', days: [3], order: 1, items: [item('bodyweight-walking-lunge', 3, '10 each'), item('bench-dips', 3, '10'), item('glute-kickback', 3, '12'), item('side-bridge', 3, '20s'), item('dead-bug', 3, '8 each')] },
      { name: 'Cardio Burn', days: [2, 6], order: 2, items: [item('jumping-jacks', 4, '45s'), item('mountain-climbers', 4, '30s'), item('bodyweight-squat', 3, '20')] },
      mobility(3),
    ]
  return [
    { name: 'Full Body A', days: [1, 5], order: 0, items: [item('goblet-squat', 3, '10'), item('dumbbell-bench-press', 3, '10'), item('one-arm-dumbbell-row', 3, '10'), item('butt-lift-bridge', 3, '12'), item('plank', 3, '30s')] },
    { name: 'Full Body B', days: [3], order: 1, items: [item('dumbbell-lunges', 3, '8 each'), item('pushups', 3, '8-12'), item('dumbbell-shoulder-press', 3, '10'), item('stiff-legged-dumbbell-deadlift', 3, '10'), item('dead-bug', 3, '8 each')] },
    { name: 'Cardio Burn', days: [2, 6], order: 2, items: [item('jumping-jacks', 4, '45s'), item('mountain-climbers', 4, '30s'), item('one-arm-kettlebell-swings', 3, '10 each')] },
    mobility(3),
  ]
}

export const replaceRoutines = async (equipment: Equipment) => {
  const now = Date.now()
  await db.transaction('rw', db.routines, async () => {
    await db.routines.clear()
    for (const r of routinesFor(equipment)) await db.routines.add({ ...r, id: uid(), createdAt: now, updatedAt: now })
  })
}

export const seedIfEmpty = async () => {
  const seeded = await db.kv.get('seeded')
  if (seeded) return
  const now = Date.now()
  await db.transaction('rw', db.routines, db.kv, async () => {
    for (const r of routinesFor()) await db.routines.add({ ...r, id: uid(), createdAt: now, updatedAt: now })
    await db.kv.put({ key: 'seeded', value: true })
  })
}
