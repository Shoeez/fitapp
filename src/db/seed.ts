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

const withFocus = (plan: Plan, equipment: Equipment, focus: string[], max = 7): Plan => {
  let slot = 0
  for (const f of focus) {
    for (const [id, sets, reps] of FOCUS_EXTRAS[f]?.[equipment] ?? []) {
      if (!getExercise(id)) continue
      // alternate between the two strength days
      const r = plan[slot++ % 2]
      if (r.items.some((x) => x.exerciseId === id) || r.items.length >= max) continue
      r.items.push(item(id, sets, reps))
    }
  }
  return plan
}

export type Level = 'new' | 'some' | 'lots'
export type Length = 'short' | 'medium' | 'long'
export type TrainOpts = { level?: Level; length?: Length; avoid?: string[] }

// full body twice a week plus cardio, built around the equipment you have and the areas you picked
export const routinesFor = (equipment: Equipment = 'dumbbells', focus: string[] = [], o: TrainOpts = {}): Plan => {
  const plan = baseRoutines(equipment, o.level ?? 'some')
  // easier swaps for sore spots
  for (const r of plan) {
    const seen = new Set<string>()
    r.items = r.items
      .map((it) => {
        let id = it.exerciseId
        // first swap the person can actually do with their equipment
        for (const a of o.avoid ?? []) {
          const opts = AVOID[a]?.[id]
          const pick = (Array.isArray(opts) ? opts : opts ? [opts] : []).find((x) => canUse(equipment, x))
          if (pick) id = pick
        }
        if (id === it.exerciseId) return it
        const e = getExercise(id)!
        return e.kind === 'cardio' ? item(id) : { ...item(id), sets: it.sets, reps: e.kind === 'reps' && /\d/.test(it.reps) && !/s$|min/.test(it.reps) ? it.reps : e.reps }
      })
      .filter((it) => (seen.has(it.exerciseId) ? false : (seen.add(it.exerciseId), true)))
  }
  // fewer moves for short sessions, cardio and mobility stay as they are
  const keep = o.length === 'short' ? 4 : o.length === 'long' ? 6 : 5
  for (const r of plan) if (!/cardio|mobility/i.test(r.name)) r.items = r.items.slice(0, keep)
  const out = withFocus(plan, equipment, focus, o.length === 'long' ? 8 : o.length === 'short' ? 5 : 7)
  // focus extras can bring back a move that was swapped out
  const bad = new Set((o.avoid ?? []).flatMap((a) => Object.keys(AVOID[a] ?? {})))
  for (const r of out) r.items = r.items.filter((it, i) => i < 2 || !bad.has(it.exerciseId) || /cardio|mobility/i.test(r.name))
  return out
}

const HOME = ['Dumbbells', 'Bodyweight', 'Kettlebell', 'Band', 'Other']
const canUse = (eq: Equipment, id: string) => {
  const e = getExercise(id)?.equipment ?? ''
  return eq === 'gym' || (eq === 'dumbbells' ? HOME.includes(e) : e === 'Bodyweight' || e === 'Band')
}

// swaps by sore spot, from the move to gentler ones in order of preference
const AVOID: Record<string, Record<string, string | string[]>> = {
  knees: {
    'barbell-squat': 'leg-press',
    'goblet-squat': ['leg-press', 'stiff-legged-dumbbell-deadlift'],
    'bodyweight-squat': 'butt-lift-bridge',
    'dumbbell-lunges': 'single-leg-glute-bridge',
    'bodyweight-walking-lunge': 'single-leg-glute-bridge',
    'split-squat-with-dumbbells': 'single-leg-glute-bridge',
    'dumbbell-step-ups': 'single-leg-glute-bridge',
    'step-up-with-knee-raise': 'butt-lift-bridge',
    'jumping-jacks': ['bicycling-stationary', 'one-arm-kettlebell-swings', 'butt-lift-bridge'],
    'mountain-climbers': 'dead-bug',
    'freehand-jump-squat': 'butt-lift-bridge',
  },
  back: {
    'barbell-deadlift': 'barbell-hip-thrust',
    'romanian-deadlift': 'barbell-hip-thrust',
    'stiff-legged-dumbbell-deadlift': 'single-leg-glute-bridge',
    'bent-over-barbell-row': 'seated-cable-rows',
    'bent-over-two-dumbbell-row': 'dumbbell-incline-row',
    'barbell-squat': 'leg-press',
    'one-arm-kettlebell-swings': 'butt-lift-bridge',
    superman: 'dead-bug',
    'russian-twist': 'dead-bug',
  },
  shoulders: {
    'standing-military-press': 'face-pull',
    'machine-shoulder-military-press': 'face-pull',
    'seated-dumbbell-press': 'reverse-flyes',
    'dumbbell-shoulder-press': 'reverse-flyes',
    'arnold-dumbbell-press': 'reverse-flyes',
    'barbell-bench-press---medium-grip': 'dumbbell-floor-press',
    'decline-push-up': 'pushups',
    'bench-dips': ['triceps-pushdown', 'push-ups---close-triceps-position'],
    pullups: ['wide-grip-lat-pulldown', 'inverted-row'],
  },
  wrists: {
    pushups: ['dumbbell-floor-press', 'incline-push-up'],
    'decline-push-up': ['dumbbell-floor-press', 'incline-push-up'],
    'incline-push-up': 'dumbbell-floor-press',
    'push-ups---close-triceps-position': ['standing-dumbbell-triceps-extension', 'bench-dips'],
    'mountain-climbers': 'dead-bug',
    'bench-dips': ['standing-dumbbell-triceps-extension', 'superman'],
  },
}

// sets and reps by experience, the first lift of the day is the heavy one
const dose = (level: Level, main: boolean): [number, string] =>
  level === 'new' ? [3, '10-12'] : level === 'lots' ? (main ? [4, '5-6'] : [3, '8-10']) : main ? [4, '6-8'] : [3, '8-12']

const day = (level: Level, ids: string[], core: [string, number, string]): RoutineItem[] => [
  ...ids.map((id, i) => {
    const [sets, reps] = dose(level, i === 0)
    const it = item(id, sets, reps)
    return i === 0 && level !== 'new' ? { ...it, rest: Math.max(it.rest, 120) } : it
  }),
  item(...core),
]

const baseRoutines = (equipment: Equipment, level: Level): Plan => {
  const L = (a: string, b: string, c: string) => (level === 'new' ? a : level === 'lots' ? c : b)
  if (equipment === 'gym')
    return [
      {
        name: 'Full Body A',
        days: [1, 5],
        order: 0,
        items: day(level, [L('leg-press', 'barbell-squat', 'barbell-squat'), L('dumbbell-bench-press', 'barbell-bench-press---medium-grip', 'barbell-bench-press---medium-grip'), L('wide-grip-lat-pulldown', 'wide-grip-lat-pulldown', 'pullups'), L('lying-leg-curls', 'romanian-deadlift', 'romanian-deadlift'), 'side-lateral-raise'], ['plank', 3, '30s']),
      },
      {
        name: 'Full Body B',
        days: [3],
        order: 1,
        items: day(level, [L('barbell-hip-thrust', 'romanian-deadlift', 'barbell-deadlift'), L('machine-shoulder-military-press', 'standing-military-press', 'standing-military-press'), L('seated-cable-rows', 'bent-over-barbell-row', 'bent-over-barbell-row'), L('split-squat-with-dumbbells', 'split-squat-with-dumbbells', 'dumbbell-lunges'), 'incline-dumbbell-press'], [L('dead-bug', 'pallof-press', 'hanging-leg-raise'), 3, L('8 each', '10 each', '10')]),
      },
      { name: 'Cardio Burn', days: [2, 6], order: 2, items: [item('walking-treadmill', 1, '25 min'), item('rowing-stationary', 1, '10 min')] },
      mobility(3),
    ]
  if (equipment === 'bodyweight')
    return [
      {
        name: 'Full Body A',
        days: [1, 5],
        order: 0,
        items: day(level, [L('bodyweight-squat', 'bodyweight-squat', 'freehand-jump-squat'), L('incline-push-up', 'pushups', 'decline-push-up'), L('superman', 'inverted-row', 'pullups'), 'single-leg-glute-bridge', 'side-bridge'], ['plank', 3, L('20s', '30s', '45s')]),
      },
      {
        name: 'Full Body B',
        days: [3],
        order: 1,
        items: day(level, [L('bodyweight-walking-lunge', 'bodyweight-walking-lunge', 'step-up-with-knee-raise'), L('pushups', 'push-ups---close-triceps-position', 'push-ups---close-triceps-position'), L('superman', 'superman', 'chin-up'), 'butt-lift-bridge', 'bench-dips'], ['dead-bug', 3, '8 each']),
      },
      { name: 'Cardio Burn', days: [2, 6], order: 2, items: [item('jumping-jacks', 4, '45s'), item('mountain-climbers', 4, '30s'), item('bodyweight-squat', 3, '20')] },
      mobility(3),
    ]
  return [
    {
      name: 'Full Body A',
      days: [1, 5],
      order: 0,
      items: day(level, ['goblet-squat', L('dumbbell-floor-press', 'dumbbell-bench-press', 'dumbbell-bench-press'), 'one-arm-dumbbell-row', 'stiff-legged-dumbbell-deadlift', 'side-lateral-raise'], ['plank', 3, '30s']),
    },
    {
      name: 'Full Body B',
      days: [3],
      order: 1,
      items: day(level, [L('dumbbell-squat', 'split-squat-with-dumbbells', 'dumbbell-rear-lunge'), L('seated-dumbbell-press', 'seated-dumbbell-press', 'arnold-dumbbell-press'), 'bent-over-two-dumbbell-row', L('incline-push-up', 'pushups', 'decline-push-up'), 'hammer-curls'], ['dead-bug', 3, '8 each']),
    },
    { name: 'Cardio Burn', days: [2, 6], order: 2, items: [item('jumping-jacks', 4, '45s'), item('mountain-climbers', 4, '30s'), item('one-arm-kettlebell-swings', 3, '10 each')] },
    mobility(3),
  ]
}

export const replaceRoutines = async (equipment: Equipment, focus: string[] = [], o: TrainOpts = {}) => {
  const now = Date.now()
  await db.transaction('rw', db.routines, async () => {
    await db.routines.clear()
    for (const r of routinesFor(equipment, focus, o)) await db.routines.add({ ...r, id: uid(), createdAt: now, updatedAt: now })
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
