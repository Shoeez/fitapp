import { db, uid } from '../db/db'
import { EXERCISES, getExercise } from '../db/exercises'
import type { Routine, RoutineItem } from '../db/types'
import { dayKey, WEEKDAYS_LONG } from './date'
import { sessionDuration, sessionVolume } from './stats'
import { loadJournal } from './journal'

// how the coach reads the app's data and changes routines, as plain text tags any model can write
export const TOOLS_PROMPT = `Looking things up: you only see a summary of the person's data. When they ask about anything specific (when they ate something, how long they've trained in total, a past workout, their bench history, a weight on a date, sleep last week) look it up instead of guessing. Write only a short line like "Checking your log" and then one or more lines in this form, then stop:
<<lookup {"type":"workouts","from":"2026-01-01","to":"2026-12-31"}>>
Types:
- workouts, with optional from and to dates: every finished workout with date, minutes, sets and volume, plus totals
- exercise, with "name": every logged set of exercises whose name matches
- food, with "search" for a food name, or "date", or "from" and "to" for daily totals
- weights, checkins (sleep, energy, mood, steps) and water, each with optional from and to
- exercises, with optional "muscle", "equipment" and "category": the app's exercise library with ids
The app answers with the results and you then reply normally. Never make up results.
Changing routines: when the person asks you to build, change, add to, swap or remove exercises in a routine, first look up the library with type exercises so you use real ids, preferring their equipment. Pick proven compound lifts first, then accessories, 3 to 4 sets of 6 to 12 reps for strength work. Then explain the change briefly and end with one line per change in this form:
<<routine {"action":"create","name":"Push","days":[1,4],"items":[{"id":"exercise-id","sets":3,"reps":"8-12","rest":90}]}>>
<<routine {"action":"update","name":"Full Body A","add":[{"id":"exercise-id","sets":3,"reps":"10-12","rest":60}],"remove":["exercise-id"],"swap":[{"from":"exercise-id","to":"exercise-id"}],"days":[1,3,5],"rename":"New name"}>>
<<routine {"action":"delete","name":"Cardio Burn"}>>
Days are numbers with 0 for Sunday. Only include the fields you change. The app shows a button for the person to apply it.`

export type Lookup = { type: string; [k: string]: unknown }
export type RoutineAction = {
  action: 'create' | 'update' | 'delete'
  name: string
  rename?: string
  days?: number[]
  items?: { id: string; sets?: number; reps?: string; rest?: number }[]
  add?: { id: string; sets?: number; reps?: string; rest?: number }[]
  remove?: string[]
  swap?: { from: string; to: string }[]
}

export const pullTags = (text: string) => {
  const lookups: Lookup[] = []
  const routines: RoutineAction[] = []
  const body = text
    .replace(/<<lookup\s*([\s\S]*?)>>/g, (_, j: string) => {
      try {
        lookups.push(JSON.parse(j))
      } catch {
        // ignore a broken one
      }
      return ''
    })
    .replace(/<<routine\s*([\s\S]*?)>>/g, (_, j: string) => {
      try {
        routines.push(JSON.parse(j))
      } catch {
        // ignore a broken one
      }
      return ''
    })
  return { body, lookups, routines }
}

const inRange = (d: string, q: Lookup) => (!q.from || d >= String(q.from)) && (!q.to || d <= String(q.to))
const cap = (rows: string[], n = 120) => (rows.length > n ? [...rows.slice(-n), `(${rows.length - n} older rows left out)`] : rows)
const r1 = (n: number) => Math.round(n * 10) / 10

export const runLookup = async (q: Lookup): Promise<string> => {
  const head = `${q.type} ${JSON.stringify(q)}`
  switch (q.type) {
    case 'workouts': {
      const all = (await db.sessions.where('status').equals('done').sortBy('startedAt')).filter((s) => inRange(dayKey(s.startedAt), q))
      const mins = all.reduce((n, s) => n + sessionDuration(s) / 60, 0)
      const rows = all.map((s) => `${dayKey(s.startedAt)} ${s.name}: ${Math.round(sessionDuration(s) / 60)} min, ${s.exercises.reduce((n, e) => n + e.sets.filter((x) => x.done && !x.warmup).length, 0)} sets, ${Math.round(sessionVolume(s))} lbs volume, ${s.exercises.map((e) => getExercise(e.exerciseId)?.name ?? e.exerciseId).join(', ')}`)
      return `${head}\nTotal: ${all.length} workouts, ${Math.round(mins)} minutes (${r1(mins / 60)} hours)\n${cap(rows).join('\n')}`
    }
    case 'exercise': {
      const name = String(q.name ?? '').toLowerCase()
      const ids = new Set(EXERCISES.filter((e) => e.name.toLowerCase().includes(name) || e.id.includes(name.replace(/\s+/g, '-'))).map((e) => e.id))
      const all = await db.sessions.where('status').equals('done').sortBy('startedAt')
      const rows: string[] = []
      for (const s of all)
        for (const e of s.exercises)
          if (ids.has(e.exerciseId)) {
            const sets = e.sets.filter((x) => x.done && !x.warmup).map((x) => (x.weight ? `${x.weight}x${x.reps}` : `${x.reps}`))
            if (sets.length) rows.push(`${dayKey(s.startedAt)} ${getExercise(e.exerciseId)?.name}: ${sets.join(', ')}`)
          }
      return `${head}\n${rows.length ? cap(rows).join('\n') : 'No sets logged for that.'}`
    }
    case 'food': {
      let all = await db.food.orderBy('at').toArray()
      if (q.search) {
        const s = String(q.search).toLowerCase()
        all = all.filter((f) => f.name.toLowerCase().includes(s))
        const rows = all.map((f) => `${f.date} ${new Date(f.at).toTimeString().slice(0, 5)} ${f.meal}: ${f.name}, ${f.servings} x ${f.serving}, ${Math.round(f.kcal * f.servings)} kcal, ${Math.round(f.protein * f.servings)} g protein`)
        return `${head}\n${rows.length ? cap(rows).join('\n') : 'Never logged.'}`
      }
      if (q.date) {
        const rows = all.filter((f) => f.date === q.date).map((f) => `${f.meal}: ${f.name}, ${Math.round(f.kcal * f.servings)} kcal, ${Math.round(f.protein * f.servings)} g protein`)
        return `${head}\n${rows.length ? rows.join('\n') : 'Nothing logged that day.'}`
      }
      const by = new Map<string, { k: number; p: number }>()
      for (const f of all.filter((f) => inRange(f.date, q))) {
        const d = by.get(f.date) ?? { k: 0, p: 0 }
        d.k += f.kcal * f.servings
        d.p += f.protein * f.servings
        by.set(f.date, d)
      }
      const rows = [...by.entries()].map(([d, v]) => `${d}: ${Math.round(v.k)} kcal, ${Math.round(v.p)} g protein`)
      return `${head}\n${rows.length ? cap(rows).join('\n') : 'Nothing logged in that range.'}`
    }
    case 'weights': {
      const rows = (await db.weights.orderBy('at').toArray()).filter((w) => inRange(w.date, q)).map((w) => `${w.date}: ${w.lbs} lbs`)
      return `${head}\n${rows.length ? cap(rows).join('\n') : 'No weigh-ins in that range.'}`
    }
    case 'checkins': {
      const book = await loadJournal()
      const rows = Object.keys(book)
        .sort()
        .filter((d) => inRange(d, q))
        .map((d) => `${d}: ${JSON.stringify(book[d])}`)
      return `${head}\nEnergy and mood are 1 low to 5 great.\n${rows.length ? cap(rows).join('\n') : 'No check-ins in that range.'}`
    }
    case 'water': {
      const rows = (await db.water.toArray()).filter((w) => inRange(w.date, q) && w.ml > 0).sort((a, b) => (a.date < b.date ? -1 : 1)).map((w) => `${w.date}: ${w.ml} ml`)
      return `${head}\n${rows.length ? cap(rows).join('\n') : 'No water logged in that range.'}`
    }
    case 'exercises': {
      const m = String(q.muscle ?? '').toLowerCase()
      const eq = String(q.equipment ?? '').toLowerCase()
      const cat = String(q.category ?? '').toLowerCase()
      const rows = EXERCISES.filter(
        (e) =>
          (!m || [...e.primary, ...e.secondary].some((x) => x.includes(m) || m.includes(x))) &&
          (!eq || e.equipment.toLowerCase().includes(eq.replace(/s$/, ''))) &&
          (!cat || e.category === cat),
      ).map((e) => `${e.id} | ${e.name} | ${e.equipment} | ${e.category} | ${e.level} | ${e.primary.join(', ')}`)
      return `${head}\nid | name | equipment | category | level | main muscles\n${rows.join('\n') || 'No matches, try fewer filters.'}`
    }
    default:
      return `${head}\nUnknown lookup type.`
  }
}

// match an id the model wrote to a real exercise, by id then by name
const resolve = (id: string) => {
  if (getExercise(id)) return id
  const s = id.toLowerCase().replace(/-/g, ' ')
  return EXERCISES.find((e) => e.name.toLowerCase() === s)?.id ?? EXERCISES.find((e) => e.name.toLowerCase().includes(s))?.id ?? null
}

const toItem = (x: { id: string; sets?: number; reps?: string; rest?: number }): RoutineItem | null => {
  const id = resolve(x.id)
  if (!id) return null
  const e = getExercise(id)!
  return { exerciseId: id, sets: x.sets ?? e.sets, reps: x.reps ?? e.reps, rest: x.rest ?? e.rest }
}

const findRoutine = async (name: string) => {
  const all = await db.routines.toArray()
  const n = name.toLowerCase()
  return all.find((r) => r.name.toLowerCase() === n) ?? all.find((r) => r.name.toLowerCase().includes(n))
}

export const describeAction = (a: RoutineAction) => {
  const nm = (id: string) => getExercise(resolve(id) ?? '')?.name ?? id
  const days = a.days ? ` on ${a.days.map((d) => WEEKDAYS_LONG[d]?.slice(0, 3)).join(', ')}` : ''
  if (a.action === 'create') return `New routine “${a.name}”${days}: ${(a.items ?? []).map((x) => nm(x.id)).join(', ')}`
  if (a.action === 'delete') return `Delete “${a.name}”`
  const parts = [
    ...(a.add ?? []).map((x) => `add ${nm(x.id)}`),
    ...(a.remove ?? []).map((x) => `remove ${nm(x)}`),
    ...(a.swap ?? []).map((x) => `swap ${nm(x.from)} for ${nm(x.to)}`),
    ...(a.rename ? [`rename to ${a.rename}`] : []),
    ...(a.days ? [`train${days}`] : []),
  ]
  return `“${a.name}”: ${parts.join(', ')}`
}

export const applyRoutine = async (a: RoutineAction): Promise<string> => {
  if (a.action === 'create') {
    const items = (a.items ?? []).map(toItem).filter((x): x is RoutineItem => !!x)
    if (!items.length) return 'No known exercises in that routine'
    const order = (await db.routines.count()) + 1
    const r: Routine = { id: uid(), name: a.name, days: a.days ?? [], items, order, createdAt: Date.now(), updatedAt: Date.now() }
    await db.routines.add(r)
    return `Added ${a.name}`
  }
  const r = await findRoutine(a.name)
  if (!r) return `Couldn’t find a routine called ${a.name}`
  if (a.action === 'delete') {
    await db.routines.delete(r.id)
    return `Deleted ${r.name}`
  }
  let items = [...r.items]
  const rm = new Set((a.remove ?? []).map(resolve).filter(Boolean))
  items = items.filter((it) => !rm.has(it.exerciseId))
  for (const s of a.swap ?? []) {
    const from = resolve(s.from), to = toItem({ id: s.to })
    if (!from || !to) continue
    items = items.map((it) => (it.exerciseId === from ? { ...to, sets: it.sets, reps: to.reps, rest: to.rest } : it))
  }
  for (const x of a.add ?? []) {
    const it = toItem(x)
    if (it && !items.some((y) => y.exerciseId === it.exerciseId)) items.push(it)
  }
  await db.routines.update(r.id, { items, name: a.rename ?? r.name, days: a.days ?? r.days, updatedAt: Date.now() })
  return `Updated ${a.rename ?? r.name}`
}

// short summary of routines and lifetime totals for every chat
export const toolContext = async () => {
  const [routines, sessions, firstFood] = await Promise.all([db.routines.orderBy('order').toArray(), db.sessions.where('status').equals('done').toArray(), db.food.orderBy('at').first()])
  const mins = sessions.reduce((n, s) => n + sessionDuration(s) / 60, 0)
  const now = new Date()
  return [
    `Today is ${WEEKDAYS_LONG[now.getDay()]} ${dayKey(now)}.`,
    `All time: ${sessions.length} workouts, ${Math.round(mins)} minutes of training${firstFood ? `, logging food since ${firstFood.date}` : ''}.`,
    'Routines:',
    ...routines.map((r) => `- ${r.name} (days ${JSON.stringify(r.days)}): ${r.items.map((it) => `${it.exerciseId} ${it.sets}x${it.reps}`).join(', ')}`),
  ].join('\n')
}
