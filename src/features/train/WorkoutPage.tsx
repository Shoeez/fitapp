import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { AnimatePresence, motion } from 'motion/react'
import { Check, ChevronDown, Disc3, Flame, Info, Minus, MoreHorizontal, Play, Plus, Square, Trash2, Trophy } from 'lucide-react'
import PlateSheet, { warmupsFor } from './PlateSheet'
import { db } from '../../db/db'
import { getExercise, imageUrl } from '../../db/exercises'
import { buildSessionExercise, discardSession, finishSession, getActiveSession, lastSetsFor } from '../../db/sessions'
import type { Session, SetLog } from '../../db/types'
import { BarHeader, Button, Empty, IconButton, Page, Sheet, ui, cx } from '../../components/ui'
import Demo from '../../components/Demo'
import ExerciseInfo from '../../components/ExerciseInfo'
import ExercisePicker from '../../components/ExercisePicker'
import { fmtDuration, fmtMinutes } from '../../lib/date'
import { doneSets, sessionVolume, fmtNumber } from '../../lib/stats'
import { beep, unlockAudio } from '../../lib/beep'
import st from './Workout.module.css'
import { celebrate, chime, fromEl, haptic, rain } from '../../lib/reward'

const useNow = (ms: number) => {
  const [now, setNow] = useState(Date.now())
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), ms)
    const onVis = () => setNow(Date.now())
    document.addEventListener('visibilitychange', onVis)
    return () => {
      clearInterval(t)
      document.removeEventListener('visibilitychange', onVis)
    }
  }, [ms])
  return now
}

const parseNum = (v: string) => {
  const clean = v.replace(',', '.').replace(/[^\d.]/g, '')
  if (clean === '') return null
  const n = Number(clean)
  return Number.isFinite(n) ? n : null
}

export default function WorkoutPage() {
  const nav = useNavigate()
  const [session, setSession] = useState<Session | null | undefined>(undefined)
  const [prev, setPrev] = useState<Record<string, SetLog[] | null>>({})
  const [best, setBest] = useState<Record<string, number>>({})
  const [picker, setPicker] = useState(false)
  const [info, setInfo] = useState<string | null>(null)
  const [menu, setMenu] = useState<number | null>(null)
  const [plates, setPlates] = useState<number | null>(null)
  const [finishing, setFinishing] = useState(false)
  const [draft, setDraft] = useState<Record<string, string>>({})
  const now = useNow(500)
  const beeped = useRef<number | null>(null)
  // countdown for timed sets like planks
  const [timer, setTimer] = useState<{ ei: number; si: number; secs: number; end: number } | null>(null)
  const timerDone = useRef<(t: { ei: number; si: number; secs: number }) => void>(() => {})
  useEffect(() => {
    if (!timer || now < timer.end) return
    setTimer(null)
    beep()
    timerDone.current(timer)
  }, [now, timer])

  useEffect(() => {
    getActiveSession().then((s) => setSession(s ?? null))
  }, [])

  useEffect(() => {
    if (!session) return
    const missing = session.exercises.map((e) => e.exerciseId).filter((id) => !(id in prev))
    if (!missing.length) return
    Promise.all(missing.map(async (id) => [id, await lastSetsFor(id)] as const)).then((pairs) =>
      setPrev((p) => ({ ...p, ...Object.fromEntries(pairs) })),
    )
    // heaviest weight ever done per exercise, for the new best badge
    db.sessions
      .where('status')
      .equals('done')
      .toArray()
      .then((all) => {
        const m: Record<string, number> = {}
        for (const s of all) for (const x of s.exercises) for (const y of x.sets) if (y.done && y.weight) m[x.exerciseId] = Math.max(m[x.exerciseId] ?? 0, y.weight)
        setBest(m)
      })
  }, [session, prev])

  const commit = useCallback((next: Session) => {
    setSession(next)
    db.sessions.put(next).catch((e) => console.error('save failed', e))
  }, [])

  const restLeft = session?.restEndsAt ? Math.max(0, Math.ceil((session.restEndsAt - now) / 1000)) : 0
  useEffect(() => {
    if (session?.restEndsAt && restLeft === 0 && beeped.current !== session.restEndsAt) {
      beeped.current = session.restEndsAt
      beep()
    }
  }, [restLeft, session?.restEndsAt])

  const current = useMemo(() => {
    if (!session) return null
    for (let i = 0; i < session.exercises.length; i++) {
      const ex = session.exercises[i]
      const idx = ex.sets.findIndex((x) => !x.done)
      if (idx >= 0) return { i, set: idx }
    }
    return null
  }, [session])

  if (session === undefined) return null
  if (session === null)
    return (
      <Page bare>
        <Empty title="No active workout">
          <p style={{ marginBottom: 16 }}>Start one from the Train tab.</p>
          <Button onClick={() => nav('/train', { replace: true })}>Go to Train</Button>
        </Empty>
      </Page>
    )

  const setField = (ei: number, si: number, patch: Partial<SetLog>) => {
    const exercises = session.exercises.map((ex, i) =>
      i !== ei ? ex : { ...ex, sets: ex.sets.map((x, j) => (j === si ? { ...x, ...patch } : x)) },
    )
    commit({ ...session, exercises })
  }

  timerDone.current = (t) => {
    if (!session.exercises[t.ei]?.sets[t.si] || session.exercises[t.ei].sets[t.si].done) return
    const el = document.querySelector(`[data-timer="${t.ei}-${t.si}"]`)
    toggleDone(t.ei, t.si, { reps: t.secs }, el ?? undefined)
  }

  const toggleDone = (ei: number, si: number, patch: Partial<SetLog> = {}, el?: Element) => {
    unlockAudio()
    const ex = session.exercises[ei]
    const done = !ex.sets[si].done
    const exercises = session.exercises.map((x, i) =>
      i !== ei ? x : { ...x, sets: x.sets.map((y, j) => (j === si ? { ...y, ...patch, done } : y)) },
    )
    const anyLeft = exercises.some((x) => x.sets.some((y) => !y.done))
    if (done) {
      haptic()
      const exDone = exercises[ei].sets.every((y) => y.done)
      const w = (patch.weight ?? ex.sets[si].weight) ?? 0
      const pr = best[ex.exerciseId] !== undefined && w > best[ex.exerciseId]
      if (!anyLeft) {
        chime('big')
        rain(80)
      } else if (exDone || pr) {
        chime('done')
        fromEl(el ?? null, 40, 1.1)
      } else {
        chime('set')
        fromEl(el ?? null, 14, 0.6)
      }
    }
    const startRest = done && ex.rest > 0 && anyLeft
    commit({
      ...session,
      exercises,
      restEndsAt: startRest ? Date.now() + ex.rest * 1000 : done ? null : session.restEndsAt,
      restTotal: startRest ? ex.rest : session.restTotal,
    })
  }

  const addSet = (ei: number) => {
    const ex = session.exercises[ei]
    const last = ex.sets[ex.sets.length - 1]
    const sets = [...ex.sets, { weight: last?.weight ?? null, reps: last?.reps ?? null, done: false }]
    commit({ ...session, exercises: session.exercises.map((x, i) => (i === ei ? { ...x, sets } : x)) })
  }
  const removeSet = (ei: number) => {
    const ex = session.exercises[ei]
    if (ex.sets.length <= 1) return
    commit({ ...session, exercises: session.exercises.map((x, i) => (i === ei ? { ...x, sets: x.sets.slice(0, -1) } : x)) })
  }
  // working weight for an exercise, from what's typed, last time, or nothing
  const workWeight = (ei: number) => {
    const ex = session.exercises[ei]
    const typed = ex.sets.find((x) => !x.warmup && x.weight)?.weight
    const last = prev[ex.exerciseId]?.reduce((m, x) => Math.max(m, x.weight ?? 0), 0)
    return typed || last || 0
  }
  const addWarmups = (ei: number) => {
    const w = workWeight(ei)
    const ws = warmupsFor(w)
    commit({ ...session, exercises: session.exercises.map((x, i) => (i === ei ? { ...x, sets: [...ws, ...x.sets.filter((y) => !y.warmup)] } : x)) })
  }
  const removeExercise = (ei: number) => commit({ ...session, exercises: session.exercises.filter((_, i) => i !== ei) })
  const addExercises = async (ids: string[]) => {
    const added = await Promise.all(
      ids.map((id) => {
        const e = getExercise(id)!
        return buildSessionExercise(id, e.sets, e.reps, e.rest)
      }),
    )
    commit({ ...session, exercises: [...session.exercises, ...added] })
  }
  const adjustRest = (d: number) => {
    if (!session.restEndsAt) return
    const restEndsAt = Math.max(Date.now(), session.restEndsAt + d * 1000)
    commit({ ...session, restEndsAt, restTotal: Math.max(1, (session.restTotal ?? 60) + d) })
  }

  const done = doneSets(session)
  const elapsed = Math.floor((now - session.startedAt) / 1000)
  const cur = current ? session.exercises[current.i] : null
  const curEx = cur ? getExercise(cur.exerciseId) : null
  const restTotal = Math.max(restLeft, session.restTotal ?? 60)

  return (
    <Page bare>
      <BarHeader
        left={
          <IconButton aria-label="Minimize workout" onClick={() => nav('/')}>
            <ChevronDown size={22} />
          </IconButton>
        }
        title={
          <div className={st.headTitle}>
            <span>{session.name}</span>
            <span className="num">{fmtDuration(elapsed)}</span>
          </div>
        }
        right={
          <Button small variant="accent" onClick={() => setFinishing(true)}>
            Finish
          </Button>
        }
      />

      {curEx && current && (
        <div className={st.hero}>
          <Demo exercise={curEx} compact />
          <div className={st.heroMeta}>
            <div style={{ minWidth: 0 }}>
              <div className={st.heroName}>{curEx.name}</div>
              <div className={ui.rowSub}>
                Set {current.set + 1} of {cur!.sets.length} · target {cur!.target}
              </div>
            </div>
            <IconButton aria-label="How to do it" onClick={() => setInfo(curEx.id)}>
              <Info size={19} />
            </IconButton>
          </div>
        </div>
      )}
      {!current && session.exercises.length > 0 && (
        <div className={cx(ui.card, st.allDone)}>
          <Check size={20} color="var(--good)" />
          <div style={{ flex: 1 }}>All sets complete. Tap Finish to save.</div>
        </div>
      )}

      <div className={ui.stack}>
        {session.exercises.map((ex, ei) => {
          const e = getExercise(ex.exerciseId)
          if (!e) return null
          const p = prev[ex.exerciseId]
          const kind = e.kind
          const valLabel = kind === 'reps' ? 'Reps' : kind === 'time' ? 'Sec' : 'Min'
          // next step from last time: add weight once every set hit the top of the range
          const range = String(ex.target).match(/(\d+)\D+(\d+)/)
          const lo = range ? Number(range[1]) : Number(String(ex.target).match(/\d+/)?.[0] ?? 0)
          const hi = range ? Number(range[2]) : lo
          const lastDone = (p ?? []).filter((x) => x.done && x.reps)
          const topW = Math.max(0, ...lastDone.map((x) => x.weight ?? 0))
          const allTop = kind === 'reps' && hi > 0 && lastDone.length > 0 && lastDone.every((x) => (x.reps ?? 0) >= hi)
          const bump = topW >= 100 ? 10 : 5
          const sug = (si: number): { weight?: number; reps?: number } => {
            const l = p?.[si] ?? lastDone[lastDone.length - 1]
            if (!l || kind !== 'reps') return {}
            if (allTop && topW) return { weight: topW + bump, reps: lo }
            return { weight: l.weight ?? undefined, reps: (hi ? Math.min(hi, (l.reps ?? lo) + 1) : l.reps) ?? undefined }
          }
          const tip = allTop && topW ? `You hit ${hi} on every set last time. Try ${topW + bump} lbs today.` : lastDone.length && kind === 'reps' && topW ? `Aim for one more rep than last time at ${topW} lbs.` : ''
          return (
            <div key={`${ex.exerciseId}-${ei}`} className={cx(ui.card, st.ex)} data-current={current?.i === ei || undefined}>
              <div className={st.exHead}>
                <button type="button" className={st.exTitle} onClick={() => setInfo(e.id)}>
                  <img className={ui.thumb} src={imageUrl(e.images[0])} alt="" style={{ width: 40, height: 40 }} />
                  <div className={ui.rowMain}>
                    <div className={ui.rowTitle}>{e.name}</div>
                    <div className={ui.rowSub}>
                      {ex.sets.length} × {ex.target}
                      {ex.rest ? ` · ${ex.rest}s rest` : ''}
                    </div>
                  </div>
                </button>
                <IconButton plain aria-label="Exercise options" onClick={() => setMenu(ei)} style={{ width: 36, height: 36 }}>
                  <MoreHorizontal size={18} />
                </IconButton>
              </div>

              {tip && <div className={st.tip}>{tip}</div>}
              <div className={st.table} data-kind={kind}>
                <span className={st.th}>Set</span>
                <span className={st.th}>Last</span>
                {kind === 'reps' && <span className={st.th}>lbs</span>}
                <span className={st.th}>{valLabel}</span>
                {kind === 'time' && <span className={st.th} />}
                <span className={st.th} />
                {ex.sets.map((set, si) => {
                  const kW = `${ei}-${si}-w`
                  const kR = `${ei}-${si}-r`
                  // warm-ups don't shift the working set numbers
                  const wi = set.warmup ? -1 : ex.sets.slice(0, si).filter((x) => !x.warmup).length
                  const last = wi >= 0 ? p?.[wi] : undefined
                  const g = set.done || wi < 0 ? {} : sug(wi)
                  const running = timer?.ei === ei && timer.si === si
                  const left = running ? Math.max(0, Math.ceil((timer.end - now) / 1000)) : 0
                  const secsFor = () => parseNum(draft[kR] ?? '') || set.reps || last?.reps || lo || 30
                  return (
                    <div key={si} className={st.tr} data-done={set.done || undefined} data-warm={set.warmup || undefined}>
                      <span className={st.setNum}>
                        {set.done && kind === 'reps' && set.weight && best[ex.exerciseId] !== undefined && set.weight > best[ex.exerciseId] ? (
                          <motion.span className={st.pr} initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ type: 'spring', stiffness: 500, damping: 15 }} aria-label="New best weight">
                            <Trophy size={13} />
                          </motion.span>
                        ) : set.warmup ? (
                          'W'
                        ) : (
                          wi + 1
                        )}
                      </span>
                      <span className={cx(st.prev, 'num')}>
                        {last ? (kind === 'reps' && last.weight ? `${last.weight}×${last.reps}` : `${last.reps ?? '—'}`) : '—'}
                      </span>
                      {kind === 'reps' && (
                        <input
                          className={cx(st.cell, 'num')}
                          inputMode="decimal"
                          aria-label={`Set ${si + 1} weight in pounds`}
                          placeholder={g.weight ? String(g.weight) : '0'}
                          value={draft[kW] ?? (set.weight ?? '').toString()}
                          onChange={(ev) => setDraft((d) => ({ ...d, [kW]: ev.target.value }))}
                          onBlur={(ev) => {
                            setField(ei, si, { weight: parseNum(ev.target.value) })
                            setDraft(({ [kW]: _, ...rest }) => rest)
                          }}
                          onFocus={(ev) => ev.target.select()}
                        />
                      )}
                      {running ? (
                        <motion.span className={cx(st.cell, st.countdown, 'num')} role="timer" aria-label={`${left} seconds left`} animate={left <= 3 ? { scale: [1, 1.12, 1] } : { scale: 1 }} transition={{ duration: 0.3 }} key={left <= 3 ? left : 'run'}>
                          {left}
                        </motion.span>
                      ) : (
                      <input
                        className={cx(st.cell, 'num')}
                        inputMode="numeric"
                        aria-label={`Set ${si + 1} ${valLabel.toLowerCase()}`}
                        placeholder={g.reps ? String(g.reps) : kind === 'time' && lo ? String(lo) : '0'}
                        value={draft[kR] ?? (set.reps ?? '').toString()}
                        onChange={(ev) => setDraft((d) => ({ ...d, [kR]: ev.target.value }))}
                        onBlur={(ev) => {
                          setField(ei, si, { reps: parseNum(ev.target.value) })
                          setDraft(({ [kR]: _, ...rest }) => rest)
                        }}
                        onFocus={(ev) => ev.target.select()}
                      />
                      )}
                      {kind === 'time' && (
                        <button
                          type="button"
                          className={st.playBtn}
                          data-on={running || undefined}
                          disabled={set.done}
                          aria-label={running ? `Stop timer for set ${si + 1}` : `Start ${secsFor()} second timer for set ${si + 1}`}
                          onPointerDown={(ev) => ev.preventDefault()}
                          onClick={() => {
                            unlockAudio()
                            haptic()
                            if (running) return setTimer(null)
                            const secs = secsFor()
                            setDraft(({ [kR]: _, ...rest }) => rest)
                            setTimer({ ei, si, secs, end: Date.now() + secs * 1000 })
                          }}
                        >
                          {running ? <Square size={14} fill="currentColor" /> : <Play size={15} fill="currentColor" />}
                        </button>
                      )}
                      <motion.button
                        data-timer={`${ei}-${si}`}
                        type="button"
                        className={st.doneBtn}
                        whileTap={{ scale: 0.8 }}
                        animate={set.done ? { scale: [1, 1.25, 1] } : { scale: 1 }}
                        transition={{ type: 'spring', stiffness: 500, damping: 14 }}
                        aria-label={set.done ? `Undo set ${si + 1}` : `Complete set ${si + 1}`}
                        aria-pressed={set.done}
                        onPointerDown={(ev) => ev.preventDefault()}
                        onClick={(ev) => {
                          // commit any value still being typed before marking done
                          const patch: Partial<SetLog> = {}
                          if (draft[kW] !== undefined) patch.weight = parseNum(draft[kW])
                          if (draft[kR] !== undefined) patch.reps = parseNum(draft[kR])
                          // empty boxes take the suggested numbers
                          if (!set.done) {
                            if (kind === 'reps' && patch.weight === undefined && set.weight == null && g.weight) patch.weight = g.weight
                            if (patch.reps === undefined && set.reps == null && g.reps) patch.reps = g.reps
                            if (kind === 'time' && patch.reps === undefined && set.reps == null && lo) patch.reps = lo
                          }
                          setDraft(({ [kW]: _a, [kR]: _b, ...rest }) => rest)
                          ;(document.activeElement as HTMLElement | null)?.blur?.()
                          toggleDone(ei, si, patch, ev.currentTarget)
                        }}
                      >
                        <motion.span style={{ display: 'grid' }} animate={{ scale: set.done ? 1 : 0.85 }} transition={{ type: 'spring', stiffness: 600, damping: 16 }}>
                          <Check size={17} strokeWidth={2.6} />
                        </motion.span>
                      </motion.button>
                    </div>
                  )
                })}
              </div>
              <div className={st.setTools}>
                <Button small variant="ghost" onClick={() => removeSet(ei)} disabled={ex.sets.length <= 1}>
                  <Minus size={15} /> Set
                </Button>
                <Button small variant="ghost" onClick={() => addSet(ei)}>
                  <Plus size={15} /> Set
                </Button>
              </div>
            </div>
          )
        })}

        <Button variant="secondary" block onClick={() => setPicker(true)}>
          <Plus size={18} /> Add exercise
        </Button>
      </div>
      {restLeft > 0 && <div style={{ height: 96 }} aria-hidden />}

      <AnimatePresence>
      {session.restEndsAt && restLeft > 0 && (
        <motion.div
          className={st.rest}
          role="timer"
          aria-live="off"
          initial={{ y: '100%' }}
          animate={{ y: 0 }}
          exit={{ y: '100%' }}
          transition={{ type: 'spring', stiffness: 380, damping: 34 }}
        >
          <motion.div className={st.restBar} animate={{ scaleX: Math.min(1, restLeft / restTotal) }} transition={{ type: 'spring', stiffness: 90, damping: 20 }} />
          <div className={st.restInner}>
            <div style={{ minWidth: 0 }}>
              <div className={ui.rowSub}>Rest</div>
              <div className={cx(st.restTime, 'num')}>{fmtDuration(restLeft)}</div>
            </div>
            <div className={st.restBtns}>
              <Button small variant="secondary" onClick={() => adjustRest(-15)}>
                −15
              </Button>
              <Button small variant="secondary" onClick={() => adjustRest(15)}>
                +15
              </Button>
              <Button small variant="primary" onClick={() => commit({ ...session, restEndsAt: null })}>
                Skip
              </Button>
            </div>
          </div>
        </motion.div>
      )}
      </AnimatePresence>

      <ExercisePicker open={picker} onClose={() => setPicker(false)} onDone={addExercises} />

      <Sheet open={info !== null} onClose={() => setInfo(null)} title={info ? getExercise(info)?.name : ''}>
        {info && getExercise(info) && <ExerciseInfo exercise={getExercise(info)!} compact />}
      </Sheet>

      <Sheet open={menu !== null} onClose={() => setMenu(null)} title={menu !== null ? getExercise(session.exercises[menu]?.exerciseId)?.name : ''}>
        <div className={ui.stack}>
          <Button
            variant="secondary"
            block
            onClick={() => {
              const id = session.exercises[menu!].exerciseId
              setMenu(null)
              setInfo(id)
            }}
          >
            <Info size={17} /> How to do it
          </Button>
          {menu !== null && getExercise(session.exercises[menu]?.exerciseId)?.kind === 'reps' && (
            <>
              <Button
                variant="secondary"
                block
                disabled={!workWeight(menu)}
                onClick={() => {
                  addWarmups(menu!)
                  setMenu(null)
                }}
              >
                <Flame size={17} /> {workWeight(menu) ? `Add warm-up sets for ${workWeight(menu)} lbs` : 'Type a weight first to add warm-ups'}
              </Button>
              <Button
                variant="secondary"
                block
                onClick={() => {
                  setPlates(workWeight(menu!) || 135)
                  setMenu(null)
                }}
              >
                <Disc3 size={17} /> Plate math
              </Button>
            </>
          )}
          <Button
            variant="danger"
            block
            onClick={() => {
              removeExercise(menu!)
              setMenu(null)
            }}
          >
            <Trash2 size={17} /> Remove from workout
          </Button>
        </div>
      </Sheet>

      <PlateSheet open={plates !== null} weight={plates ?? 135} onClose={() => setPlates(null)} />

      <Sheet open={finishing} onClose={() => setFinishing(false)} title="Finish workout">
        <div className={st.summary}>
          <div>
            <div className={cx(st.sumNum, 'num')}>{fmtMinutes(elapsed)}</div>
            <div className={ui.rowSub}>Duration</div>
          </div>
          <div>
            <div className={cx(st.sumNum, 'num')}>{done}</div>
            <div className={ui.rowSub}>Sets</div>
          </div>
          <div>
            <div className={cx(st.sumNum, 'num')}>{fmtNumber(sessionVolume(session))}</div>
            <div className={ui.rowSub}>lbs lifted</div>
          </div>
        </div>
        {done === 0 && (
          <p className={ui.muted} style={{ marginBottom: 16 }}>
            No sets are checked off yet. Only completed sets are saved.
          </p>
        )}
        <div className={ui.stack}>
          <Button
            variant="accent"
            block
            disabled={done === 0}
            onClick={async () => {
              // iOS only buzzes inside the tap itself, so fire it before any await
              haptic()
              const mins = Math.max(1, Math.round((Date.now() - session.startedAt) / 60000))
              const prs = session.exercises.filter((x) => best[x.exerciseId] !== undefined && x.sets.some((y) => y.done && (y.weight ?? 0) > best[x.exerciseId])).length
              await finishSession(session.id)
              celebrate({
                check: true,
                title: 'Workout complete',
                sub: prs ? `${prs} new best${prs > 1 ? 's' : ''} today. You are getting stronger.` : 'That is one more in the bank. Your muscle thanks you.',
                stats: [
                  { label: 'minutes', value: String(mins) },
                  { label: 'sets', value: String(done) },
                  { label: 'lbs lifted', value: fmtNumber(sessionVolume(session)) },
                ],
                // load the summary once the moment is closed, so the ring animates smoothly
                onClose: () => nav(`/progress/session/${session.id}`, { replace: true }),
              })
            }}
          >
            Save workout
          </Button>
          <Button
            variant="ghost"
            block
            style={{ color: 'var(--bad)' }}
            onClick={async () => {
              await discardSession(session.id)
              nav('/train', { replace: true })
            }}
          >
            Discard workout
          </Button>
        </div>
      </Sheet>
    </Page>
  )
}
