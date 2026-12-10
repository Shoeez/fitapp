import { db, uid } from './db'
import { getExercise } from './exercises'
import type { Routine, Session, SessionExercise, SetLog } from './types'

const firstNumber = (s: string) => {
  const m = s.match(/\d+/)
  return m ? Number(m[0]) : null
}

// most recent completed sets for an exercise, used to prefill weights
export const lastSetsFor = async (exerciseId: string): Promise<SetLog[] | null> => {
  const recent = await db.sessions.where('status').equals('done').reverse().sortBy('startedAt')
  for (const s of recent) {
    const ex = s.exercises.find((x) => x.exerciseId === exerciseId)
    if (ex && ex.sets.some((x) => x.done && !x.warmup)) return ex.sets.filter((x) => x.done && !x.warmup)
  }
  return null
}

export const buildSessionExercise = async (exerciseId: string, sets: number, reps: string, rest: number): Promise<SessionExercise> => {
  const e = getExercise(exerciseId)
  const prev = await lastSetsFor(exerciseId)
  const target = firstNumber(reps)
  return {
    exerciseId,
    rest,
    target: reps,
    sets: Array.from({ length: sets }, (_, i) => ({
      weight: e?.kind === 'reps' ? (prev?.[i]?.weight ?? prev?.[prev.length - 1]?.weight ?? null) : null,
      reps: prev?.[i]?.reps ?? target,
      done: false,
    })),
  }
}

export const getActiveSession = () => db.sessions.where('status').equals('active').first()

export const startSession = async (routine: Routine | null): Promise<string> => {
  const active = await getActiveSession()
  if (active) return active.id
  const exercises: SessionExercise[] = []
  if (routine) {
    for (const it of routine.items) exercises.push(await buildSessionExercise(it.exerciseId, it.sets, it.reps, it.rest))
  }
  const s: Session = {
    id: uid(),
    routineId: routine?.id ?? null,
    name: routine?.name ?? 'Quick workout',
    status: 'active',
    startedAt: Date.now(),
    endedAt: null,
    exercises,
    restEndsAt: null,
  }
  await db.sessions.add(s)
  return s.id
}

export const finishSession = async (id: string) => {
  const s = await db.sessions.get(id)
  if (!s) return
  // drop exercises with nothing logged
  const exercises = s.exercises
    .map((ex) => ({ ...ex, sets: ex.sets.filter((x) => x.done) }))
    .filter((ex) => ex.sets.length > 0)
  await db.sessions.update(id, { status: 'done', endedAt: Date.now(), exercises, restEndsAt: null })
}

export const discardSession = (id: string) => db.sessions.delete(id)
