import { useMemo } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { motion } from 'motion/react'
import { ChevronRight, Clock, Dumbbell, MessageCircle, Play, Plus, Search, Trophy, Zap } from 'lucide-react'
import { db } from '../../db/db'
import { CATEGORIES, EXERCISES, getExercise, imageUrl } from '../../db/exercises'
import { getActiveSession, startSession } from '../../db/sessions'
import type { Routine, Session } from '../../db/types'
import { Button, Empty, Header, IconButton, Page, Section, ui, cx } from '../../components/ui'
import { DAY, WEEKDAYS_LONG, daysLabel, relativeDay, startOfDay, startOfWeek } from '../../lib/date'
import { weekSummary } from '../../lib/stats'
import { useSettings } from '../../lib/settings'
import { MUSCLES, group } from '../../lib/muscles'
import { haptic } from '../../lib/reward'
import st from './Train.module.css'

const MLink = motion.create(Link)

const minutesOf = (r: Routine) => Math.max(10, Math.round(r.items.reduce((n, it) => n + it.sets * (Math.min(it.rest, 150) + 40), 0) / 60 / 5) * 5)
const musclesOf = (r: Routine) => [...new Set(r.items.flatMap((it) => (getExercise(it.exerciseId)?.primary ?? []).map(group)))]

// the routine planned for today, else the next planned one
const upNext = (routines: Routine[], doneToday: Set<string>) => {
  const dow = new Date().getDay()
  const today = routines.find((r) => r.items.length && r.days.includes(dow) && !doneToday.has(r.id))
  if (today) return { r: today, when: 'Today' }
  for (let k = 1; k <= 7; k++) {
    const d = (dow + k) % 7
    const r = routines.find((x) => x.items.length && x.days.includes(d))
    if (r) return { r, when: k === 1 ? 'Tomorrow' : WEEKDAYS_LONG[d], rest: true }
  }
  const any = routines.find((r) => r.items.length)
  return any ? { r: any, when: 'Any day' } : null
}

export default function TrainPage() {
  const nav = useNavigate()
  const settings = useSettings()
  const routines = useLiveQuery(() => db.routines.orderBy('order').toArray(), [])
  const active = useLiveQuery(() => getActiveSession(), [])
  const sessions = useLiveQuery(() => db.sessions.where('status').equals('done').sortBy('startedAt'), [])

  const start = async (r: Routine | null) => {
    haptic()
    await startSession(r)
    nav('/workout')
  }

  const info = useMemo(() => {
    const list = sessions ?? []
    const today0 = startOfDay().getTime()
    const doneToday = new Set(list.filter((s) => s.startedAt >= today0 && s.routineId).map((s) => s.routineId!))
    const lastOf = new Map<string, number>()
    for (const s of list) if (s.routineId) lastOf.set(s.routineId, s.startedAt)
    // weeks in a row that hit the goal, this week counts once it is hit
    let weeks = 0
    for (let w = 0; w < 52; w++) {
      const n = weekSummary(list, new Date(startOfWeek().getTime() - w * 7 * DAY)).count
      if (n >= settings.weeklyGoal) weeks++
      else if (w > 0) break
    }
    return { doneToday, lastOf, week: weekSummary(list).count, weeks, ready: readiness(list), bests: recentBests(list) }
  }, [sessions, settings.weeklyGoal])

  const next = routines ? upNext(routines, info.doneToday) : null
  const hero = next?.r
  const img = hero && getExercise(hero.items[0]?.exerciseId)

  return (
    <Page tone="graphite">
      <Header
        title="Train"
        actions={
          <>
            <IconButton aria-label="Ask the coach" onClick={() => nav('/coach')}>
              <MessageCircle size={19} />
            </IconButton>
            <IconButton aria-label="Search exercises" onClick={() => nav('/train/library')}>
              <Search size={19} />
            </IconButton>
            <IconButton aria-label="New routine" onClick={() => nav('/train/routine/new')}>
              <Plus size={20} />
            </IconButton>
          </>
        }
      />

      {active && (
        <Link to="/workout" className={cx(ui.card, ui.cardPress, st.resume)}>
          <span className={st.livePulse} />
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontWeight: 600 }}>Workout in progress</div>
            <div className={ui.rowSub}>{active.name}, tap to jump back in</div>
          </div>
          <ChevronRight size={20} />
        </Link>
      )}

      {hero && !active && (
        <motion.div className={st.hero} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ type: 'spring', stiffness: 260, damping: 26 }}>
          {img && <img className={st.heroImg} src={imageUrl(img.images[0])} alt="" />}
          <div className={st.heroShade} />
          <div className={st.heroBody}>
            <span className={st.heroWhen} data-rest={next?.rest || undefined}>
              {next?.rest ? `Rest day · next up ${next.when}` : next?.when === 'Today' ? "Today's workout" : `Up next · ${next?.when}`}
            </span>
            <h2 className={st.heroName}>{hero.name}</h2>
            <div className={st.heroMeta}>
              <span>
                <Dumbbell size={13} /> {hero.items.length} exercises
              </span>
              <span>
                <Clock size={13} /> ~{minutesOf(hero)} min
              </span>
              {info.lastOf.get(hero.id) && <span>Last {relativeDay(info.lastOf.get(hero.id)!).toLowerCase()}</span>}
            </div>
            <div className={st.heroMuscles}>
              {musclesOf(hero)
                .slice(0, 4)
                .map((m) => (
                  <span key={m}>{m}</span>
                ))}
            </div>
            <motion.button type="button" className={st.heroGo} whileTap={{ scale: 0.95 }} onClick={() => start(hero)}>
              <Play size={17} fill="currentColor" /> {next?.rest ? 'Start anyway' : 'Start workout'}
            </motion.button>
          </div>
        </motion.div>
      )}

      <div className={st.weekRow}>
        <div className={cx(ui.card, st.goal)}>
          <div className={st.goalTop}>
            <span>This week</span>
            <b className="num">
              {info.week}
              <small>/{settings.weeklyGoal}</small>
            </b>
          </div>
          <div className={st.segs}>
            {Array.from({ length: settings.weeklyGoal }, (_, i) => (
              <motion.i key={i} data-on={i < info.week || undefined} initial={{ scaleX: 0 }} animate={{ scaleX: 1 }} transition={{ delay: 0.1 + i * 0.06 }} />
            ))}
          </div>
        </div>
        <div className={cx(ui.card, st.goal)}>
          <div className={st.goalTop}>
            <span>Goal streak</span>
            <b className="num">
              {info.weeks}
              <small> wk</small>
            </b>
          </div>
          <div className={st.goalSub}>{info.weeks ? 'Weeks in a row on goal' : 'Hit your goal to start one'}</div>
        </div>
      </div>

      {sessions && sessions.length > 0 && (
        <Section title="Muscle readiness">
          <div className={cx(ui.card, st.ready)}>
            {info.ready.map((m) => (
              <div key={m.k} className={st.rItem} data-s={m.s}>
                <svg viewBox="0 0 36 36" aria-hidden>
                  <circle cx="18" cy="18" r="15" />
                  <motion.circle cx="18" cy="18" r="15" data-fill initial={{ pathLength: 0 }} animate={{ pathLength: m.pct }} transition={{ type: 'spring', stiffness: 80, damping: 18 }} />
                </svg>
                <b>{m.k}</b>
                <small>{m.s === 'sore' ? 'Recovering' : m.s === 'ready' ? 'Ready' : m.h === null ? 'Not trained' : 'Due'}</small>
              </div>
            ))}
          </div>
        </Section>
      )}

      {info.bests.length > 0 && (
        <Section title="Recent bests">
          <div className={ui.list}>
            {info.bests.map((b) => (
              <button key={b.id + b.at} type="button" className={ui.row} onClick={() => nav(`/train/exercise/${b.id}`)}>
                <span className={st.bestIcon}>
                  <Trophy size={15} />
                </span>
                <div className={ui.rowMain}>
                  <div className={ui.rowTitle}>{b.name}</div>
                  <div className={ui.rowSub}>
                    {relativeDay(b.at)}
                    {b.prev ? `, up from ${b.prev} lbs` : ''}
                  </div>
                </div>
                <b className={cx(st.bestVal, 'num')}>
                  {b.w}×{b.reps}
                </b>
              </button>
            ))}
          </div>
        </Section>
      )}

      <Section title="Routines" link={<Link to="/train/routine/new">New</Link>}>
        {routines?.length === 0 && (
          <Empty title="No routines yet">
            <p style={{ marginBottom: 16 }}>Build one from the exercise library or ask the coach to make one.</p>
            <Button onClick={() => nav('/train/routine/new')}>Create routine</Button>
          </Empty>
        )}
        <div className={ui.list}>
          {routines?.map((r) => (
            <div key={r.id} className={cx(ui.row, st.rRow)}>
              <button type="button" className={st.rMain} onClick={() => nav(`/train/routine/${r.id}`)}>
                <div className={st.thumbs}>
                  {r.items.slice(0, 3).map((it, i) => {
                    const e = getExercise(it.exerciseId)
                    return e ? <img key={i} src={imageUrl(e.images[0])} alt="" loading="lazy" /> : null
                  })}
                </div>
                <div className={ui.rowMain}>
                  <div className={ui.rowTitle}>{r.name}</div>
                  <div className={ui.rowSub}>
                    {daysLabel(r.days)} · {r.items.length} exercises · ~{minutesOf(r)} min
                  </div>
                </div>
              </button>
              <motion.button type="button" className={st.play} whileTap={{ scale: 0.88 }} onClick={() => start(r)} disabled={!!active || !r.items.length} aria-label={`Start ${r.name}`}>
                <Play size={15} fill="currentColor" />
              </motion.button>
            </div>
          ))}
          <button type="button" className={cx(ui.row, st.quick)} onClick={() => start(null)} disabled={!!active}>
            <span className={ui.iconCircle}>
              <Zap size={18} />
            </span>
            <div className={ui.rowMain}>
              <div className={ui.rowTitle}>Empty workout</div>
              <div className={ui.rowSub}>Add exercises as you go</div>
            </div>
            <ChevronRight size={18} color="var(--text-3)" />
          </button>
        </div>
      </Section>

      <Section title="Exercise library" link={<Link to="/train/library">See all</Link>}>
        <div className={st.cats}>
          {CATEGORIES.map((c) => (
            <MLink key={c.id} whileTap={{ scale: 0.95 }} to={`/train/library?c=${c.id}`} className={cx(ui.card, ui.cardPress, st.cat)}>
              <span className={st.catName}>{c.label}</span>
              <span className={ui.rowSub}>{EXERCISES.filter((e) => e.category === c.id).length}</span>
            </MLink>
          ))}
        </div>
      </Section>
    </Page>
  )
}

// hours since each muscle last did real work, 48h to recover
function readiness(list: Session[]) {
  const last = new Map<string, number>()
  for (const s of list)
    for (const ex of s.exercises) {
      if (!ex.sets.some((x) => x.done && !x.warmup)) continue
      for (const m of getExercise(ex.exerciseId)?.primary ?? []) last.set(group(m), Math.max(last.get(group(m)) ?? 0, s.endedAt ?? s.startedAt))
    }
  return MUSCLES.map((k) => {
    const t = last.get(k)
    const h = t ? (Date.now() - t) / 3600e3 : null
    const s = h === null ? 'due' : h < 48 ? 'sore' : h < 120 ? 'ready' : 'due'
    return { k, h, s, pct: h === null ? 1 : Math.min(1, h / 48) }
  })
}

// heaviest weight beaten in the last 30 days, newest first
function recentBests(list: Session[]) {
  const best = new Map<string, number>()
  const out: { id: string; name: string; w: number; reps: number; prev: number; at: number }[] = []
  const since = Date.now() - 30 * DAY
  for (const s of list)
    for (const ex of s.exercises) {
      const top = ex.sets.filter((x) => x.done && !x.warmup && x.weight).sort((a, b) => (b.weight ?? 0) - (a.weight ?? 0))[0]
      if (!top?.weight) continue
      const prev = best.get(ex.exerciseId)
      if (prev !== undefined && top.weight > prev && s.startedAt >= since) {
        out.push({ id: ex.exerciseId, name: getExercise(ex.exerciseId)?.name ?? ex.exerciseId, w: top.weight, reps: top.reps ?? 0, prev, at: s.startedAt })
      }
      best.set(ex.exerciseId, Math.max(prev ?? 0, top.weight))
    }
  // keep the newest per exercise
  const seen = new Set<string>()
  return out
    .reverse()
    .filter((b) => (seen.has(b.id) ? false : (seen.add(b.id), true)))
    .slice(0, 4)
}
