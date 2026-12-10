import { getExercise } from '../db/exercises'
import type { Session } from '../db/types'
import { DAY, dayKey, startOfWeek } from './date'

export const sessionDuration = (s: Session) =>
  Math.round(((s.endedAt ?? Date.now()) - s.startedAt) / 1000)

export const sessionVolume = (s: Session) => {
  let v = 0
  for (const ex of s.exercises) {
    const e = getExercise(ex.exerciseId)
    if (e && e.kind !== 'reps') continue
    for (const set of ex.sets) if (set.done && !set.warmup && set.weight && set.reps) v += set.weight * set.reps
  }
  return Math.round(v)
}

export const doneSets = (s: Session) =>
  s.exercises.reduce((n, ex) => n + ex.sets.filter((x) => x.done && !x.warmup).length, 0)

export const totalSets = (s: Session) => s.exercises.reduce((n, ex) => n + ex.sets.length, 0)

export const sessionsByDay = (sessions: Session[]) => {
  const map = new Map<string, Session[]>()
  for (const s of sessions) {
    const k = dayKey(s.startedAt)
    const list = map.get(k) ?? []
    list.push(s)
    map.set(k, list)
  }
  return map
}

export const weekSummary = (sessions: Session[], weekStart = startOfWeek()) => {
  const from = weekStart.getTime()
  const to = from + 7 * DAY
  const list = sessions.filter((s) => s.startedAt >= from && s.startedAt < to)
  return {
    count: list.length,
    seconds: list.reduce((n, s) => n + sessionDuration(s), 0),
    volume: list.reduce((n, s) => n + sessionVolume(s), 0),
  }
}

// consecutive weeks hitting the weekly goal, counting the current week if already met
export const weekStreak = (sessions: Session[], goal: number) => {
  let streak = 0
  let week = startOfWeek()
  const current = weekSummary(sessions, week).count
  if (current >= goal) streak++
  for (let i = 0; i < 104; i++) {
    week = new Date(week.getTime() - 7 * DAY)
    if (weekSummary(sessions, week).count >= goal) streak++
    else break
  }
  return streak
}

export const fmtNumber = (n: number) => new Intl.NumberFormat(undefined).format(n)

export const fmtCompact = (n: number) =>
  n >= 10000 ? new Intl.NumberFormat(undefined, { notation: 'compact', maximumFractionDigits: 1 }).format(n) : fmtNumber(n)
