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

// extra moves for the areas someone said they care about, by equipment
const FOCUS_EXTRAS: Record<string, Partial<Record<Equipment, [string, number, string][]>>> = {
  arms: {
    gym: [['dumbbell-bicep-curl', 3, '12'], ['triceps-pushdown', 3, '12']],
    dumbbells: [['hammer-curls', 3, '12'], ['push-ups---close-triceps-position', 3, '8-10']],
    bodyweight: [['push-ups---close-triceps-position', 3, '8-10']],
  },
  belly: {
    gym: [['air-bike', 3, '12 each']],
    dumbbells: [['air-bike', 3, '12 each'], ['russian-twist', 3, '10 each']],
    bodyweight: [['air-bike', 3, '12 each'], ['russian-twist', 3, '10 each']],
  },
  thighs: {
    gym: [['dumbbell-step-ups', 3, '10 each']],
    dumbbells: [['dumbbell-step-ups', 3, '10 each']],
    bodyweight: [['butt-lift-bridge', 3, '15']],
  },
  back: {
    gym: [['face-pull', 3, '15']],
    dumbbells: [['side-lateral-raise', 3, '12']],
    bodyweight: [['superman', 3, '12']],
  },
}

const withFocus = (plan: Plan, equipment: Equipment, focus: string[]): Plan => {
  let slot = 0
  for (const f of focus) {
    for (const [id, sets, reps] of FOCUS_EXTRAS[f]?.[equipment] ?? []) {
      if (!getExercise(id)) continue
      // alternate between the two strength days
      const r = plan[slot++ % 2]
      if (r.items.some((x) => x.exerciseId === id) || r.items.length >= 7) continue
      r.items.push(item(id, sets, reps))
    }
  }
  return plan
}

// full body twice a week plus cardio, built around the equipment you have and the areas you picked
export const routinesFor = (equipment: Equipment = 'dumbbells', focus: string[] = []): Plan => withFocus(baseRoutines(equipment), equipment, focus)

const baseRoutines = (equipment: Equipment): Plan => {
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

export const replaceRoutines = async (equipment: Equipment, focus: string[] = []) => {
  const now = Date.now()
  await db.transaction('rw', db.routines, async () => {
    await db.routines.clear()
    for (const r of routinesFor(equipment, focus)) await db.routines.add({ ...r, id: uid(), createdAt: now, updatedAt: now })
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

// put the routines on the days picked in onboarding, strength first then cardio
export const scheduleOn = async (days: number[]) => {
  if (!days.length) return
  const all = await db.routines.orderBy('order').toArray()
  const lift = all.filter((r) => !/cardio|mobility/i.test(r.name))
  const cardio = all.filter((r) => /cardio/i.test(r.name))
  const order = [...lift, ...cardio]
  if (!order.length) return
  // A, B, cardio, A, B, cardio... over the picked days
  const pick = new Map(order.map((r) => [r.id, [] as number[]]))
  const seq = days.length <= lift.length ? lift : order
  days.forEach((day, k) => pick.get(seq[k % seq.length].id)!.push(day))
  await db.transaction('rw', db.routines, async () => {
    for (const r of order) await db.routines.update(r.id, { days: pick.get(r.id)!, updatedAt: Date.now() })
  })
}
