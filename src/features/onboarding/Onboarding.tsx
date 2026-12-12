import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { useNavigate } from 'react-router-dom'
import { Check, ChevronLeft, Droplet, Dumbbell, Beef, Plus } from 'lucide-react'
import { db, uid } from '../../db/db'
import { replaceRoutines, routinesFor, scheduleOn, type Length, type Level } from '../../db/seed'
import { saveDay } from '../../lib/journal'
import { loadReminders } from '../../lib/push'
import Commit from './Commit'
import bs from './Build.module.css'
import type { Equipment, Profile, Sex } from '../../db/types'
import { Button, IconButton, Page, cx, ui } from '../../components/ui'
import Body, { bodyLevel, type Region } from '../../components/Body'
import Wheel from '../../components/Wheel'
import ParticleBody from '../../components/ParticleBody'
import { Num, Reveal } from '../../components/motion'
import { spring } from '../../lib/motion'
import { saveProfile } from '../../lib/profile'
import { saveSettings } from '../../lib/settings'
import { ACTIVITY, PACES, bmi, bmr, targets, weeksToGoal } from '../../lib/plan'
import { WEEKDAYS_SHORT, addDays, dayKey, fmtDate } from '../../lib/date'
import { getExercise, imageUrl } from '../../db/exercises'
import { fmtNumber } from '../../lib/stats'
import st from './Onboarding.module.css'

const FOCUS = [
  { id: 'belly', label: 'Belly and waist' },
  { id: 'face', label: 'Face and neck' },
  { id: 'arms', label: 'Arms' },
  { id: 'thighs', label: 'Thighs and hips' },
  { id: 'back', label: 'Back and sides' },
  { id: 'overall', label: 'Overall' },
]

const PROTECT = [
  { id: 'skin', label: 'Loose skin' },
  { id: 'stretch', label: 'Stretch marks' },
  { id: 'muscle', label: 'Muscle' },
  { id: 'energy', label: 'Energy and mood' },
  { id: 'hunger', label: 'Not feeling starved' },
  { id: 'hair', label: 'Hair and nails' },
]

const HABITS = [
  { id: 'eggs', label: 'Eggs for breakfast' },
  { id: 'skip-breakfast', label: 'Often skip breakfast' },
  { id: 'rice-bread', label: 'Rice or bread most meals' },
  { id: 'delivery', label: 'Food delivery or takeout' },
  { id: 'fast-food', label: 'Fast food a few times a week' },
  { id: 'sugary-drinks', label: 'Soda or sweet drinks' },
  { id: 'sweet-coffee', label: 'Coffee or tea with sugar' },
  { id: 'late-snacks', label: 'Late night snacking' },
  { id: 'water', label: 'Drink plenty of water' },
  { id: 'cook', label: 'Cook at home' },
]

const EQUIPMENT: { id: Equipment; label: string; sub: string }[] = [
  { id: 'gym', label: 'Gym', sub: 'Machines, cables and free weights' },
  { id: 'dumbbells', label: 'Dumbbells at home', sub: 'A pair of adjustable dumbbells' },
  { id: 'bodyweight', label: 'No equipment', sub: 'Bodyweight only' },
]

interface Draft {
  name: string
  sex: Sex | null
  age: string
  height: string
  weight: string
  goal: string
  focus: string[]
  activity: number | null
  pace: number
  habits: string[]
  protect: string[]
  equipment: Equipment | null
  obstacles: string[]
  days: number[]
  time: string
  level: Level | null
  length: Length
  avoid: string[]
  sleep: number | null
}

const LEVELS: { id: Level; label: string; sub: string }[] = [
  { id: 'new', label: 'New to it', sub: 'Never lifted or it has been years' },
  { id: 'some', label: 'Some experience', sub: 'I know the main lifts' },
  { id: 'lots', label: 'Lots', sub: 'I train often and know my numbers' },
]
const LENGTHS: { id: Length; label: string; sub: string }[] = [
  { id: 'short', label: '20 to 30 min', sub: '4 exercises' },
  { id: 'medium', label: '30 to 45 min', sub: '5 to 6 exercises' },
  { id: 'long', label: '45 to 60 min', sub: '6 to 8 exercises' },
]
const SORE = [
  { id: 'knees', label: 'Knees' },
  { id: 'back', label: 'Lower back' },
  { id: 'shoulders', label: 'Shoulders' },
  { id: 'wrists', label: 'Wrists' },
]
const SLEEPS = [5, 6, 7, 8, 9]

export const OBSTACLES = [
  { id: 'cravings', label: 'Cravings at night' },
  { id: 'weekends', label: 'Weekends and going out' },
  { id: 'stress', label: 'Eating when stressed or bored' },
  { id: 'time', label: 'Not enough time' },
  { id: 'motivation', label: 'Losing motivation after a few weeks' },
  { id: 'portions', label: 'Big portions' },
  { id: 'social', label: 'Family or friends eating differently' },
  { id: 'plateaus', label: 'Scale not moving' },
]
const DAY_LETTERS = ['S', 'M', 'T', 'W', 'T', 'F', 'S']
const TIMES = [
  { id: '07:00', label: 'Morning', sub: 'Before the day starts' },
  { id: '12:30', label: 'Midday', sub: 'Lunch break' },
  { id: '17:30', label: 'After work or school', sub: 'Late afternoon' },
  { id: '20:00', label: 'Evening', sub: 'After dinner' },
]

const LBS = Array.from({ length: 431 }, (_, i) => i + 70)
const KGS = Array.from({ length: 196 }, (_, i) => i + 32)

// whole and tenth wheels for weight, kept in lbs, kg is only for display
function WeightPick({ value, onChange, children }: { value: string; onChange: (v: string) => void; children?: ReactNode }) {
  const [unit, setUnit] = useState<'lb' | 'kg'>(() => (navigator.language === 'en-US' ? 'lb' : 'kg'))
  const lbs = Math.min(500, Math.max(70, Number(value) || 180))
  const kg = Math.round(lbs / 2.20462)
  const emit = (n: number) => onChange(String(Math.round(n * 10) / 10))
  useEffect(() => {
    if (String(lbs) !== value) emit(lbs)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  return (
    <div className={st.heightPick}>
      <div className={st.unitSeg} role="tablist" aria-label="Units">
        {(['lb', 'kg'] as const).map((u) => (
          <button key={u} type="button" role="tab" aria-selected={unit === u} className={unit === u ? st.unitOn : undefined} onClick={() => setUnit(u)}>
            {u}
          </button>
        ))}
      </div>
      {children}
      <p className={st.tapHint}>Scroll, or tap the number to type it</p>
      {unit === 'lb' ? (
        <div className={st.pick}>
          <Wheel key="lb" values={LBS} value={Math.round(lbs)} onChange={emit} label="pounds" width={130} rows={5} />
          <span className={st.pickUnit}>lbs</span>
        </div>
      ) : (
        <div className={st.pick}>
          <Wheel key="kg" values={KGS} value={Math.min(227, Math.max(32, kg))} onChange={(n) => emit(n * 2.20462)} label="kilograms" width={110} rows={5} />
          <span className={st.pickUnit}>kg</span>
        </div>
      )}
    </div>
  )
}

const AGES = Array.from({ length: 87 }, (_, i) => i + 14)
function AgePick({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const v = Math.min(100, Math.max(14, Number(value) || 30))
  useEffect(() => {
    if (String(v) !== value) onChange(String(v))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  return (
    <div className={st.pick}>
      <Wheel values={AGES} value={v} onChange={(n) => onChange(String(n))} label="years" width={120} />
      <span className={st.pickUnit}>years</span>
    </div>
  )
}

const CMS = Array.from({ length: 111 }, (_, i) => i + 120)
const FEET = [4, 5, 6, 7]
const INCHES = Array.from({ length: 12 }, (_, i) => i)
function HeightPick({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const [unit, setUnit] = useState<'ft' | 'cm'>(() => (navigator.language === 'en-US' ? 'ft' : 'cm'))
  const cm = Math.min(230, Math.max(120, Number(value) || 170))
  const totalIn = Math.round(cm / 2.54)
  const ft = Math.min(7, Math.max(4, Math.floor(totalIn / 12)))
  const inch = Math.min(11, totalIn - ft * 12)
  useEffect(() => {
    if (String(cm) !== value) onChange(String(cm))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  const fromImperial = (f: number, i: number) => onChange(String(Math.min(230, Math.max(120, Math.round((f * 12 + i) * 2.54)))))
  return (
    <div className={st.heightPick}>
      <div className={st.unitSeg} role="tablist" aria-label="Units">
        {(['ft', 'cm'] as const).map((u) => (
          <button key={u} type="button" role="tab" aria-selected={unit === u} className={unit === u ? st.unitOn : undefined} onClick={() => setUnit(u)}>
            {u === 'ft' ? 'ft, in' : 'cm'}
          </button>
        ))}
      </div>
      {unit === 'cm' ? (
        <div className={st.pick}>
          <Wheel key="cm" values={CMS} value={cm} onChange={(n) => onChange(String(n))} label="cm" width={120} />
          <span className={st.pickUnit}>cm</span>
        </div>
      ) : (
        <div className={st.pick}>
          <Wheel key="ft" values={FEET} value={ft} onChange={(f) => fromImperial(f, inch)} label="feet" width={80} format={(f) => `${f}′`} />
          <Wheel key="in" values={INCHES} value={inch} onChange={(i) => fromImperial(ft, i)} label="inches" width={80} format={(i) => `${i}″`} />
        </div>
      )}
      <div className={st.pickNote}>{unit === 'cm' ? `about ${ft}′${inch}″` : `${cm} cm`}</div>
    </div>
  )
}

function Option({ on, onClick, children, sub }: { on: boolean; onClick: () => void; children: ReactNode; sub?: string }) {
  return (
    <motion.button type="button" className={cx(st.option, on && st.optionOn)} onClick={onClick} aria-pressed={on} whileTap={{ scale: 0.97 }} transition={spring}>
      <div style={{ minWidth: 0, flex: 1 }}>
        <div className={st.optionLabel}>{children}</div>
        {sub && <div className={ui.rowSub}>{sub}</div>}
      </div>
      <span className={cx(st.radio, on && st.radioOn)}>
        <AnimatePresence>
          {on && (
            <motion.span initial={{ scale: 0 }} animate={{ scale: 1 }} exit={{ scale: 0 }} transition={{ type: 'spring', stiffness: 600, damping: 18 }} style={{ display: 'grid' }}>
              <Check size={14} strokeWidth={3} />
            </motion.span>
          )}
        </AnimatePresence>
      </span>
    </motion.button>
  )
}

function Chip({ on, onClick, children }: { on: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <motion.button type="button" layout className={cx(st.chip, on && st.chipOn)} onClick={onClick} aria-pressed={on} whileTap={{ scale: 0.93 }} transition={spring}>
      <AnimatePresence initial={false}>
        {on && (
          <motion.span initial={{ width: 0, opacity: 0 }} animate={{ width: 18, opacity: 1 }} exit={{ width: 0, opacity: 0 }} transition={spring} style={{ display: 'inline-flex', overflow: 'hidden' }}>
            <Check size={14} strokeWidth={3} />
          </motion.span>
        )}
      </AnimatePresence>
      {children}
    </motion.button>
  )
}

// lets people add an answer we did not think of
function OwnChip({ onAdd, placeholder }: { onAdd: (v: string) => void; placeholder: string }) {
  const [open, setOpen] = useState(false)
  const [v, setV] = useState('')
  const add = () => {
    const t = v.trim()
    if (t) onAdd(t.slice(0, 40))
    setV('')
    setOpen(false)
  }
  return (
    <motion.div layout className={st.own} transition={spring}>
      <AnimatePresence mode="popLayout" initial={false}>
        {open ? (
          <motion.input
            key="in"
            autoFocus
            className={st.ownInput}
            value={v}
            placeholder={placeholder}
            onChange={(e) => setV(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault()
                add()
              }
            }}
            onBlur={add}
            initial={{ opacity: 0, width: 80 }}
            animate={{ opacity: 1, width: 200 }}
            exit={{ opacity: 0 }}
            transition={spring}
          />
        ) : (
          <motion.button key="btn" type="button" className={st.ownBtn} onClick={() => setOpen(true)} whileTap={{ scale: 0.93 }} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <Plus size={14} strokeWidth={2.6} /> Your own
          </motion.button>
        )}
      </AnimatePresence>
    </motion.div>
  )
}

// anything picked that is not one of the preset ids came from the person
const customs = (picked: string[], presets: { id: string }[]) => picked.filter((x) => !presets.some((p) => p.id === x))

const FOCUS_REGIONS: Record<string, Region[]> = {
  belly: ['belly'],
  face: ['face'],
  arms: ['arms'],
  thighs: ['thighs'],
  back: ['chest'],
  overall: ['face', 'chest', 'belly', 'arms', 'thighs'],
}
const REGION_FOCUS: Record<Region, string> = { face: 'face', chest: 'back', belly: 'belly', arms: 'arms', thighs: 'thighs' }


// one body that dissolves and reforms as the other, so nobody is left out
function IntroFigure() {
  const [sex, setSex] = useState<Sex>('female')
  useEffect(() => {
    const t = setInterval(() => setSex((x) => (x === 'male' ? 'female' : 'male')), 5200)
    return () => clearInterval(t)
  }, [])
  const [touched, setTouched] = useState(false)
  return (
    <div className={st.introFig} onPointerDown={() => setTouched(true)}>
      <ParticleBody sex={sex} level={1} interactive inset={0.14} className={st.introCanvas} />
      <span className={st.introHint} data-gone={touched || undefined}>
        Touch it
      </span>
    </div>
  )
}

// a short pause that shows real work: the body slims toward the goal while each number lands
type BuildRow = { label: string; sub: string; value: number; unit: string; fmt?: (n: number) => string; text?: string; think: string[] }
function Building({ sex, now, goal, name, rows, onDone }: { sex: Sex; now: number; goal: number; name: string; rows: BuildRow[]; onDone: () => void }) {
  const [k, setK] = useState(0)
  // which line of working the current row is showing
  const [w, setW] = useState(0)
  useEffect(() => {
    if (k > rows.length) {
      const t = setTimeout(onDone, 1100)
      return () => clearTimeout(t)
    }
    if (k === 0) {
      const t = setTimeout(() => setK(1), 600)
      return () => clearTimeout(t)
    }
    const lines = rows[k - 1]?.think ?? []
    if (w < lines.length) {
      // longer lines take a bit longer, so it does not feel like a metronome
      const t = setTimeout(() => setW(w + 1), 260 + (lines[w]?.length ?? 20) * 9 + ((k * 7 + w * 13) % 5) * 60)
      return () => clearTimeout(t)
    }
    const t = setTimeout(() => {
      setW(0)
      setK(k + 1)
    }, 220)
    return () => clearTimeout(t)
  }, [k, w, onDone, rows])
  // row k-1 is being worked out, rows before it are done
  const doneN = Math.max(0, k - 1) + (k > rows.length ? 1 : 0)
  const active = k >= 1 && k <= rows.length ? k - 1 : -1
  const lines = active >= 0 ? rows[active].think : []
  const part = active >= 0 && lines.length ? Math.min(1, w / lines.length) : 0
  const pct = Math.min(1, (doneN + part) / rows.length)
  const lvl = Math.round(now + (goal - now) * pct)
  const finished = k > rows.length
  const line = finished ? 'All set' : active >= 0 ? lines[Math.min(w, lines.length - 1)] : 'Reading your answers'
  return (
    <div className={bs.wrap}>
      <div className={bs.stage}>
        <svg viewBox="0 0 200 200" className={bs.ring} aria-hidden>
          <defs>
            <linearGradient id="bring" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0" stopColor="#ffb27a" />
              <stop offset="1" stopColor="var(--accent)" />
            </linearGradient>
          </defs>
          <circle cx="100" cy="100" r="94" className={bs.track} />
          {Array.from({ length: 60 }, (_, i) => (
            <line key={i} x1="100" y1="2" x2="100" y2={i % 5 ? 6 : 9} className={bs.tickMark} data-on={i / 60 < pct || undefined} transform={`rotate(${i * 6 + 90} 100 100)`} />
          ))}
          <motion.circle cx="100" cy="100" r="94" className={bs.arc} pathLength={1} initial={{ pathLength: 0 }} animate={{ pathLength: pct }} transition={{ type: 'spring', stiffness: 50, damping: 16 }} />
        </svg>
        <div className={bs.fig}>
          <ParticleBody sex={sex} level={lvl} />
        </div>
        <div className={bs.pct} data-done={finished || undefined}>
          <span className="num">{Math.round(pct * 100)}</span>%
        </div>
      </div>

      <motion.h2 key={String(finished)} className={bs.title} initial={{ opacity: 0, y: 8, filter: 'blur(6px)' }} animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }} transition={{ type: 'spring', stiffness: 180, damping: 20 }}>
        {finished ? `Your plan is ready, ${name}` : `Building your plan, ${name}`}
      </motion.h2>
      <div className={bs.line}>
        <AnimatePresence mode="wait">
          <motion.span key={line} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: 0.2 }}>
            {!finished && <i className={bs.pulse} />}
            {line}
          </motion.span>
        </AnimatePresence>
      </div>

      <div className={bs.grid}>
        {rows.map((r, j) => {
          const state = j < doneN ? 'done' : j === active ? 'active' : 'wait'
          return (
            <motion.div key={r.label} className={bs.tile} data-s={state} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 + j * 0.05, type: 'spring', stiffness: 260, damping: 24 }}>
              <div className={bs.label}>{r.label}</div>
              <div className={bs.value}>
                {state === 'done' ? (
                  <motion.span initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', stiffness: 420, damping: 16 }}>
                    <b className="num">{r.text ?? <Num value={r.value} format={r.fmt} />}</b>
                    <small>{r.unit}</small>
                  </motion.span>
                ) : state === 'active' ? (
                  <span className={bs.dots}>
                    <i />
                    <i />
                    <i />
                  </span>
                ) : (
                  <span className={bs.dash} />
                )}
              </div>
              <div className={bs.sub}>{state === 'done' ? r.sub : state === 'active' ? 'Working it out' : ' '}</div>
            </motion.div>
          )
        })}
      </div>
    </div>
  )
}

const WHY: Record<string, string> = {
  'Full Body A': 'Strength keeps your muscle while you eat less, so what you lose is fat.',
  'Full Body B': 'Different moves for the same muscles, plus the areas you picked.',
  'Cardio Burn': 'Extra burn on the days in between, easy on recovery.',
  'Mobility Reset': 'Loosens hips and back so the other days feel better.',
}

const PROTECT_TIPS: Record<string, string> = {
  skin: 'Your pace gives skin time to adapt, and strength work plus protein helps it. After a very large loss some loose skin can still happen, and it often tightens over a year or two.',
  stretch: 'Stretch marks mostly come from changing size quickly. A steady pace and plenty of water is the best prevention, and older marks fade to silver with time.',
  muscle: 'Protein is set higher and your workouts are strength first, so what you lose is fat, not muscle.',
  energy: 'A moderate deficit keeps your energy up. If you feel flat for days, eat at maintenance for a day or two.',
  hunger: 'Protein and fiber at every meal keep you full. Fullness takes about 20 minutes to land, so eat a little slower.',
  hair: 'Hair and nails suffer when protein or calories drop too low. Your targets stay above that line.',
}

const TIPS: Record<string, string> = {
  eggs: 'Eggs are a great start. Two give you 12 g of protein for about 140 calories.',
  'skip-breakfast': 'Skipping breakfast is fine. Just make lunch protein heavy so you are not starving by 4pm.',
  'rice-bread': 'Keep rice or bread to one fist sized portion per meal and fill the rest with protein and veg.',
  delivery: 'Log a delivery order before you place it. Seeing the number first changes what you pick.',
  'fast-food': 'At fast food spots, a grilled option and no sugary drink usually saves 400 to 600 calories.',
  'sugary-drinks': 'Swapping one soda a day for a zero sugar one saves about 1,000 calories a week.',
  'sweet-coffee': 'Each sugar packet is about 16 calories. Cutting two a day adds up to a pound in 3 months.',
  'late-snacks': 'Eat dinner a little later or plan a small protein snack so the night craving has an answer.',
  cook: 'Cooking at home is your biggest edge. Weigh oil, it is the easiest 200 calories to miss.',
  water: 'Already drinking water is a big win. A glass before each meal helps you feel full sooner.',
}

export default function Onboarding() {
  const nav = useNavigate()
  const [step, setStepRaw] = useState(0)
  const [built, setBuilt] = useState(false)
  const [committed, setCommitted] = useState(false)
  const doneBuilding = useCallback(() => setBuilt(true), [])
  const [dir, setDir] = useState(1)
  const setStep = (n: number) => {
    setDir(n > step ? 1 : -1)
    setStepRaw(n)
  }
  const [d, setD] = useState<Draft>({ name: '', sex: null, age: '28', height: '170', weight: '190', goal: '', focus: [], activity: null, pace: 1, habits: [], protect: [], equipment: null, obstacles: [], days: [1, 3, 5], time: '17:30', level: null, length: 'medium', avoid: [], sleep: null })
  const set = (patch: Partial<Draft>) => setD((x) => ({ ...x, ...patch }))
  const toggle = (k: 'focus' | 'habits' | 'protect' | 'obstacles' | 'avoid', id: string) => set({ [k]: d[k].includes(id) ? d[k].filter((x) => x !== id) : [...d[k], id] } as Partial<Draft>)

  const num = (v: string) => Number(v)
  const profile: Profile | null = useMemo(() => {
    if (!d.sex || !d.activity || !d.equipment) return null
    return {
      sex: d.sex,
      age: num(d.age),
      heightCm: num(d.height),
      startWeightLbs: num(d.weight),
      goalWeightLbs: num(d.goal),
      activity: d.activity,
      paceLbs: d.pace,
      focus: d.focus,
      habits: d.habits,
      protect: d.protect,
      equipment: d.equipment,
      obstacles: d.obstacles,
      level: d.level ?? 'some',
      sessionLength: d.length,
      avoid: d.avoid,
      createdAt: Date.now(),
    }
  }, [d])

  const first = d.name.trim() || 'friend'
  const lvlNow = num(d.height) && num(d.weight) ? bodyLevel(num(d.height), num(d.weight)) : 1
  const lvlGoal = num(d.height) && num(d.goal) ? bodyLevel(num(d.height), num(d.goal)) : lvlNow
  const focusRegions = [...new Set(d.focus.flatMap((f) => FOCUS_REGIONS[f] ?? []))]
  const skinCare = d.protect.includes('skin') || d.protect.includes('stretch')
  // fastest preset that stays near half a percent of body weight a week
  const bestPace = [...PACES].reverse().find((p) => (p.value / Math.max(1, num(d.weight))) * 100 <= 0.6)?.value ?? PACES[0].value
  const steps: { key: string; title: string; sub?: string; valid: boolean; body: ReactNode }[] = [
    {
      key: 'name',
      title: 'First, what should we call you?',
      sub: 'This plan is built around you, so let’s start with your name.',
      valid: d.name.trim().length > 0,
      body: <input className={cx(ui.input, st.bigInput)} value={d.name} onChange={(e) => set({ name: e.target.value })} placeholder="First name" autoFocus maxLength={24} autoComplete="given-name" />,
    },
    {
      key: 'sex',
      title: `Nice to meet you, ${first}.`,
      sub: 'Which sex should we use for your calorie math? It only changes how we estimate what your body burns.',
      valid: !!d.sex,
      body: (
        <div className={st.sexPick}>
          {(['female', 'male'] as const).map((x) => (
            <motion.button key={x} type="button" className={st.sexCard} data-on={d.sex === x || undefined} aria-pressed={d.sex === x} onClick={() => set({ sex: x })} whileTap={{ scale: 0.96 }} transition={spring}>
              <div className={st.sexFig}>
                <Body sex={x} finish={d.sex === x ? 'glow' : 'silver'} />
              </div>
              <span>{x === 'male' ? 'Male' : 'Female'}</span>
            </motion.button>
          ))}
        </div>
      ),
    },
    {
      key: 'age',
      title: `How old are you, ${first}?`,
      sub: 'Metabolism slows a little each decade, so this tunes your target.',
      valid: num(d.age) >= 14 && num(d.age) <= 100,
      body: <AgePick value={d.age} onChange={(v) => set({ age: v })} />,
    },
    {
      key: 'height',
      title: 'How tall are you?',
      sub: 'Used with your weight to work out what your body burns.',
      valid: num(d.height) >= 120 && num(d.height) <= 230,
      body: <HeightPick value={d.height} onChange={(v) => set({ height: v })} />,
    },
    {
      key: 'weight',
      title: 'What do you weigh today?',
      sub: 'Your best guess is fine. You can update it any time.',
      valid: num(d.weight) >= 70 && num(d.weight) <= 700,
      body: (
        <>
          <WeightPick value={d.weight} onChange={(v) => set({ weight: v })}>
            <div className={st.pickNote}>Morning, before eating, is most accurate</div>
          </WeightPick>
        </>
      ),
    },
    {
      key: 'goal',
      title: 'Where do you want to get to?',
      sub: d.height && num(d.goal) ? `That is a BMI of ${bmi(num(d.height), num(d.goal)).toFixed(1)}. A healthy range is about 18.5 to 25.` : 'Pick a first milestone. You can always set a new one later.',
      valid: num(d.goal) >= 70 && num(d.goal) < num(d.weight) + 50,
      body: (
        <>
        <WeightPick value={d.goal} onChange={(v) => set({ goal: v })}>
          {num(d.weight) > num(d.goal) ? (
            <div className={st.toLose}>
              <b className="num">{Math.round((num(d.weight) - num(d.goal)) * 10) / 10}</b> lbs to lose
              <span>{Math.round(((num(d.weight) - num(d.goal)) / num(d.weight)) * 100)}% of your weight</span>
            </div>
          ) : (
            <div className={st.pickNote}>Pick a weight below today’s</div>
          )}
        </WeightPick>
        </>
      ),
    },
    {
      key: 'focus',
      title: `What do you most want to lose, ${first}?`,
      sub: 'Fat comes off the whole body, not one spot. Losing overall fat is what slims your face and stomach, and we track your waist so you see it.',
      valid: d.focus.length > 0,
      body: (
        <div className={st.focusPick}>
          <div className={st.focusFig}>
            <Body sex={d.sex ?? undefined} level={lvlNow} finish="glow" regions={focusRegions} color="#ff7a45" onRegion={(r) => toggle('focus', REGION_FOCUS[r])} />
            <span className={st.focusHint}>Tap the body</span>
          </div>
          <div className={st.focusList}>
            {FOCUS.map((f) => (
              <Chip key={f.id} on={d.focus.includes(f.id)} onClick={() => toggle('focus', f.id)}>
                {f.label}
              </Chip>
            ))}
            {customs(d.focus, FOCUS).map((c) => (
              <Chip key={c} on onClick={() => toggle('focus', c)}>
                {c}
              </Chip>
            ))}
            <OwnChip placeholder="Like double chin" onAdd={(v) => !d.focus.includes(v) && toggle('focus', v)} />
          </div>
        </div>
      ),
    },
    {
      key: 'protect',
      title: 'While you lose it, what do you want to protect?',
      sub: 'Losing a lot quickly can leave loose skin and stretch marks, and costs muscle. We set your pace and protein around what matters to you.',
      valid: true,
      body: (
        <div className={st.chips}>
          {PROTECT.map((f) => (
            <Chip key={f.id} on={d.protect.includes(f.id)} onClick={() => toggle('protect', f.id)}>
              {f.label}
            </Chip>
          ))}
          {customs(d.protect, PROTECT).map((c) => (
            <Chip key={c} on onClick={() => toggle('protect', c)}>
              {c}
            </Chip>
          ))}
          <OwnChip placeholder="Like my sleep" onAdd={(v) => !d.protect.includes(v) && toggle('protect', v)} />
        </div>
      ),
    },
    {
      key: 'activity',
      title: 'How active is a normal day?',
      sub: 'Not counting workouts.',
      valid: !!d.activity,
      body: (
        <div className={st.options}>
          {ACTIVITY.map((a) => (
            <Option key={a.value} on={d.activity === a.value} onClick={() => set({ activity: a.value })} sub={a.sub}>
              {a.label}
            </Option>
          ))}
        </div>
      ),
    },
    {
      key: 'pace',
      title: 'How fast do you want to lose it?',
      sub: skinCare
        ? 'For skin, slower is kinder. Around half a percent of your weight a week gives it time to adapt.'
        : 'Slower is easier to stick with and keeps more muscle.',
      valid: true,
      body: (
        <div className={st.options}>
          {PACES.map((p) => {
            const pct = (p.value / Math.max(1, num(d.weight))) * 100
            const wk = num(d.weight) > num(d.goal) ? Math.ceil((num(d.weight) - num(d.goal)) / p.value) : 0
            const risky = skinCare && pct > 0.75
            return (
              <Option key={p.value} on={d.pace === p.value} onClick={() => set({ pace: p.value })} sub={`${p.sub}${wk ? ` · about ${wk < 104 ? `${wk} weeks` : `${Math.round(wk / 52)} years`}` : ''}`}>
                <span className={st.paceRow}>
                  {p.label}
                  {risky && <em className={st.paceWarn}>Harder on skin</em>}
                  {skinCare && !risky && p.value === bestPace && <em className={st.paceGood}>Best for skin</em>}
                </span>
              </Option>
            )
          })}
        </div>
      ),
    },
    {
      key: 'habits',
      title: 'What does a normal food day look like?',
      sub: 'No judgement. Pick everything that sounds like you and your tips will be built around it.',
      valid: true,
      body: (
        <div className={st.chips}>
          {HABITS.map((f) => (
            <Chip key={f.id} on={d.habits.includes(f.id)} onClick={() => toggle('habits', f.id)}>
              {f.label}
            </Chip>
          ))}
          {customs(d.habits, HABITS).map((c) => (
            <Chip key={c} on onClick={() => toggle('habits', c)}>
              {c}
            </Chip>
          ))}
          <OwnChip placeholder="Like big dinners" onAdd={(v) => !d.habits.includes(v) && toggle('habits', v)} />
        </div>
      ),
    },
    {
      key: 'obstacles',
      title: 'What usually gets in the way?',
      sub: 'Everyone has a few. Knowing yours lets the coach and your tips plan around them.',
      valid: true,
      body: (
        <div className={st.chips}>
          {OBSTACLES.map((f) => (
            <Chip key={f.id} on={d.obstacles.includes(f.id)} onClick={() => toggle('obstacles', f.id)}>
              {f.label}
            </Chip>
          ))}
          {customs(d.obstacles, OBSTACLES).map((c) => (
            <Chip key={c} on onClick={() => toggle('obstacles', c)}>
              {c}
            </Chip>
          ))}
          <OwnChip placeholder="Like night shifts" onAdd={(v) => !d.obstacles.includes(v) && toggle('obstacles', v)} />
        </div>
      ),
    },
    {
      key: 'equipment',
      title: 'Where will you train?',
      sub: 'Your starter routines are built around this.',
      valid: !!d.equipment,
      body: (
        <div className={st.options}>
          {EQUIPMENT.map((e) => (
            <Option key={e.id} on={d.equipment === e.id} onClick={() => set({ equipment: e.id })} sub={e.sub}>
              {e.label}
            </Option>
          ))}
        </div>
      ),
    },
    {
      key: 'level',
      title: 'How much have you trained before?',
      sub: 'Beginners get simpler moves and lighter sets. Experienced lifters get the heavy compound lifts first.',
      valid: !!d.level,
      body: (
        <div className={st.options}>
          {LEVELS.map((x) => (
            <Option key={x.id} on={d.level === x.id} onClick={() => set({ level: x.id })} sub={x.sub}>
              {x.label}
            </Option>
          ))}
        </div>
      ),
    },
    {
      key: 'avoid',
      title: 'Anything that hurts or needs care?',
      sub: d.avoid.length ? 'Those moves get swapped for gentler ones that still work the same muscles.' : 'Skip if nothing bothers you.',
      valid: true,
      body: (
        <div className={st.chips}>
          {SORE.map((f) => (
            <Chip key={f.id} on={d.avoid.includes(f.id)} onClick={() => toggle('avoid', f.id)}>
              {f.label}
            </Chip>
          ))}
        </div>
      ),
    },
    {
      key: 'length',
      title: 'How long can a workout be?',
      sub: 'Shorter sessions keep only the moves that matter most.',
      valid: true,
      body: (
        <div className={st.options}>
          {LENGTHS.map((x) => (
            <Option key={x.id} on={d.length === x.id} onClick={() => set({ length: x.id })} sub={x.sub}>
              {x.label}
            </Option>
          ))}
        </div>
      ),
    },
    {
      key: 'sleep',
      title: 'How much do you usually sleep?',
      sub: d.sleep !== null && d.sleep < 7 ? 'Under 7 hours makes hunger harder to manage. The daily check-in will help you spot it.' : 'Sleep changes hunger and energy. You can log it each day in a two second check-in.',
      valid: d.sleep !== null,
      body: (
        <div className={st.days}>
          {SLEEPS.map((h) => (
            <motion.button key={h} type="button" className={cx(st.day, d.sleep === h && st.dayOn)} aria-pressed={d.sleep === h} aria-label={`${h} hours`} whileTap={{ scale: 0.88 }} onClick={() => set({ sleep: h })}>
              {h === 5 ? '≤5' : h === 9 ? '9+' : h}
            </motion.button>
          ))}
        </div>
      ),
    },
    {
      key: 'days',
      title: `Last one, ${first}. When can you work out?`,
      sub: d.days.length < 2 ? 'Two or more days a week makes the biggest difference.' : `${d.days.length} days a week. Your routines go on these days and reminders come at this time.`,
      valid: d.days.length > 0,
      body: (
        <>
          <div className={st.days}>
            {DAY_LETTERS.map((l, k) => {
              const on = d.days.includes(k)
              return (
                <motion.button key={k} type="button" className={cx(st.day, on && st.dayOn)} aria-pressed={on} aria-label={['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][k]} whileTap={{ scale: 0.88 }} onClick={() => set({ days: on ? d.days.filter((x) => x !== k) : [...d.days, k].sort() })}>
                  {l}
                </motion.button>
              )
            })}
          </div>
          <div className={st.options} style={{ marginTop: 18 }}>
            {TIMES.map((x) => (
              <Option key={x.id} on={d.time === x.id} onClick={() => set({ time: x.id })} sub={x.sub}>
                {x.label}
              </Option>
            ))}
          </div>
        </>
      ),
    },
  ]

  const next = () => {
    const nextKey = steps[step]?.key
    if (nextKey === 'goal' && !d.goal) set({ goal: String(Math.round(num(d.weight) * 0.9)) })
    // start skin minded people on a skin friendly pace, they can still pick faster
    if (nextKey === 'activity' && skinCare && d.pace > bestPace) set({ pace: bestPace })
    setStep(step + 1)
  }

  const finish = async () => {
    if (!profile) return
    const t = targets(profile, profile.startWeightLbs)
    await saveProfile(profile)
    await saveSettings({ name: d.name.trim(), heightCm: profile.heightCm, waterGoalMl: t.waterMl, weeklyGoal: Math.max(1, d.days.length) })
    const existing = await db.weights.where('date').equals(dayKey()).first()
    await db.weights.put({ id: existing?.id ?? uid(), date: dayKey(), lbs: profile.startWeightLbs, at: Date.now() })
    const done = await db.sessions.where('status').equals('done').count()
    if (done === 0) {
      await replaceRoutines(profile.equipment, profile.focus, { level: profile.level, length: profile.sessionLength, avoid: profile.avoid })
      await scheduleOn(d.days)
    }
    if (d.sleep !== null) await saveDay(dayKey(), { sleep: d.sleep })
    const rem = await loadReminders()
    await db.kv.put({ key: 'reminders', value: { ...rem, workout: { time: d.time, days: d.days } } })
    nav('/', { replace: true })
  }

  const slide = {
    initial: (dr: number) => ({ x: dr * 70, opacity: 0 }),
    animate: { x: 0, opacity: 1 },
    exit: (dr: number) => ({ x: dr * -70, opacity: 0, pointerEvents: 'none' as const }),
  }

  const i = step - 1
  let screen: ReactNode

  if (step === 0) {
    screen = (
      <div className={st.intro}>
        <div className={st.introStage}>
          <IntroFigure />
        </div>
        <Reveal i={4}>
          <h1 className={st.introTitle}>Lose weight at a pace your body can keep up with.</h1>
        </Reveal>
        <Reveal i={6}>
          <p className={st.introSub}>Answer a few questions and get calories, protein and workouts that fit you. Takes about a minute. Your data stays on this phone.</p>
        </Reveal>
        <Reveal i={8}>
          <Button variant="accent" block onClick={() => setStep(1)}>
            Get started
          </Button>
        </Reveal>
      </div>
    )
  } else if (i >= steps.length && profile && !committed) {
    const PROMISE: Record<string, string> = {
      cravings: 'When a late night craving hits, log it first, then decide',
      weekends: 'Plan one weekend meal ahead',
      stress: 'When stressed or bored, drink water and wait ten minutes',
      time: 'On busy days, do a short workout instead of skipping',
      motivation: 'Keep going when motivation dips, the habit carries me',
      portions: 'Start meals with protein and veg',
      social: 'Stick to my plan even when others eat differently',
      plateaus: 'Trust the trend when the scale stalls',
    }
    const ob = d.obstacles[0]
    const lines = [
      'Log what I eat, even on messy days',
      'Weigh in most mornings',
      `Train ${d.days.length} day${d.days.length === 1 ? '' : 's'} a week`,
      ob ? (PROMISE[ob] ?? `Ask the coach when ${ob.toLowerCase()} gets in the way`) : 'Ask the coach when a week goes sideways',
    ]
    screen = <Commit name={first} lines={lines} onDone={() => setCommitted(true)} />
  } else if (i >= steps.length && profile && !built) {
    const bt = targets(profile, profile.startWeightLbs)
    const rest = Math.round(bmr(profile, profile.startWeightLbs))
    const act = ACTIVITY.find((a) => a.value === profile.activity)
    const plan = routinesFor(profile.equipment, profile.focus, { level: profile.level, length: profile.sessionLength, avoid: profile.avoid })
    const moves = new Set(plan.flatMap((r) => r.items.map((x) => x.exerciseId))).size
    const sessions = plan.filter((r) => r.name !== 'Mobility Reset').reduce((n, r) => n + r.days.length, 0)
    const wks = weeksToGoal(profile, profile.startWeightLbs, bt.deficit)
    const guard = profile.protect?.some((x) => x === 'skin' || x === 'muscle')
    const eq = EQUIPMENT.find((e) => e.id === profile.equipment)?.label.toLowerCase() ?? 'your equipment'
    const ftIn = `${Math.floor(profile.heightCm / 30.48)}'${Math.round((profile.heightCm / 2.54) % 12)}"`
    const lbl = (list: { id: string; label: string }[], ids: string[] | undefined) => (ids ?? []).map((x) => list.find((f) => f.id === x)?.label.toLowerCase() ?? x)
    const focusL = lbl(FOCUS, profile.focus)
    const habitL = lbl(HABITS, profile.habits)
    const protectL = lbl(PROTECT, profile.protect)
    const toLose = Math.round(profile.startWeightLbs - profile.goalWeightLbs)
    const hab = (id: string, line: string) => (profile.habits.includes(id) ? [line] : [])
    const names = [...new Set(plan.flatMap((r) => r.items.map((x) => getExercise(x.exerciseId)?.name).filter(Boolean)))] as string[]
    const rows: BuildRow[] = [
      {
        label: 'Resting burn',
        sub: 'From age, height and weight',
        value: rest,
        unit: 'kcal',
        think: [`${profile.sex === 'female' ? 'Woman' : 'Man'}, ${profile.age}, ${ftIn}, ${Math.round(profile.startWeightLbs)} lbs`, 'Running the Mifflin St Jeor equation', `${fmtNumber(rest)} kcal just to keep you running`],
      },
      {
        label: 'Daily burn',
        sub: `× ${profile.activity}, ${act?.label.toLowerCase() ?? 'your activity'}`,
        value: bt.tdee,
        unit: 'kcal',
        think: [`You said ${act?.label.toLowerCase() ?? 'some activity'}`, `Adding movement on top, × ${profile.activity}`],
      },
      {
        label: 'Eat',
        sub: `${fmtNumber(bt.deficit)} under, for ${profile.paceLbs} lb a week`,
        value: bt.kcal,
        unit: 'kcal',
        think: [
          `${toLose} lbs to go at ${profile.paceLbs} lb a week`,
          ...hab('sugary-drinks', 'Swapping sweet drinks alone can cover a big part of this'),
          ...hab('late-snacks', 'Leaving room for an evening snack so nights are easier'),
          ...hab('delivery', 'Keeping takeout possible, just smaller'),
          ...hab('skip-breakfast', 'Fitting it into fewer meals since you skip breakfast'),
          `Checking it stays above the ${profile.sex === 'female' ? '1,200' : '1,500'} kcal safety floor`,
        ].slice(0, 4),
      },
      {
        label: 'Protein',
        sub: `${guard ? '1' : '0.8'} g per lb of goal weight`,
        value: bt.protein,
        unit: 'g',
        think: [protectL.length ? `Protecting ${protectL.slice(0, 2).join(' and ')}` : 'Keeping your muscle while you lose', ...hab('eggs', 'Your eggs at breakfast already help here'), `${guard ? 'Higher' : 'Standard'} protein for your goal`].slice(0, 3),
      },
      {
        label: 'Workouts',
        sub: `${moves} moves, ${eq}`,
        value: sessions,
        unit: 'a week',
        think: [`Working with ${eq}`, focusL.length ? `Extra work for ${focusL.slice(0, 2).join(' and ')}` : 'Balanced full body', ...names.slice(0, 3).map((n) => `Adding ${n}`)],
      },
      {
        label: 'Goal',
        sub: wks ? `${wks} weeks at this pace` : 'You are already there',
        value: 0,
        unit: '',
        text: wks ? fmtDate(addDays(new Date(), wks * 7), { month: 'short', day: 'numeric' }) : 'Now',
        think: [`${Math.round(profile.startWeightLbs)} to ${Math.round(profile.goalWeightLbs)} lbs`, 'Counting the weeks from today', ...(habitL.length ? [`Fitting around ${habitL[0]}`] : [])],
      },
    ]
    screen = <Building sex={profile.sex} now={lvlNow} goal={lvlGoal} name={first} rows={rows} onDone={doneBuilding} />
  } else if (i >= steps.length && profile) {
    const t = targets(profile, profile.startWeightLbs)
    const weeks = weeksToGoal(profile, profile.startWeightLbs, t.deficit)
    const goalDate = addDays(new Date(), weeks * 7)
    const tips = [...d.protect.map((h) => PROTECT_TIPS[h]), ...d.habits.map((h) => TIPS[h])].filter(Boolean).slice(0, 4)
    const focusNote = d.focus.includes('face') || d.focus.includes('belly')
    screen = (
      <div className={st.plan}>
        <Reveal i={0}>
          <p className={st.kicker}>Your plan, {first}</p>
          <div className={st.planNum}>
            <Num value={t.kcal} />
            <span>kcal / day</span>
          </div>
          <p className={st.planLine}>
            You burn about <b>{fmtNumber(t.tdee)}</b> a day. Eating {fmtNumber(t.kcal)} gives a steady {fmtNumber(t.deficit)} calorie deficit.
          </p>
        </Reveal>

        <Reveal i={2}>
          <div className={cx(ui.card, st.journey)}>
            <div className={st.journeyHead}>
              <div>
                <div className={st.jLabel}>Today</div>
                <div className={st.jVal}>
                  {profile.startWeightLbs}
                  <span>lbs</span>
                </div>
              </div>
              <div style={{ textAlign: 'right' }}>
                <div className={st.jLabel}>{weeks > 0 ? fmtDate(goalDate, { month: 'short', year: 'numeric' }) : 'Goal'}</div>
                <div className={st.jVal} style={{ color: 'var(--accent)' }}>
                  {profile.goalWeightLbs}
                  <span>lbs</span>
                </div>
              </div>
            </div>
            <svg viewBox="0 0 300 90" className={st.journeySvg} aria-hidden>
              <defs>
                <linearGradient id="jfill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0" stopColor="var(--accent)" stopOpacity="0.35" />
                  <stop offset="1" stopColor="var(--accent)" stopOpacity="0" />
                </linearGradient>
              </defs>
              <motion.path d="M8 14 C 80 20, 140 50, 292 76 L 292 90 L 8 90 Z" fill="url(#jfill)" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.9, duration: 0.6 }} />
              <motion.path
                d="M8 14 C 80 20, 140 50, 292 76"
                fill="none"
                stroke="var(--accent)"
                strokeWidth="2.5"
                strokeLinecap="round"
                initial={{ pathLength: 0 }}
                animate={{ pathLength: 1 }}
                transition={{ duration: 1.4, delay: 0.35, ease: [0.3, 0.7, 0.2, 1] }}
              />
              <circle cx="8" cy="14" r="5" fill="#fff" />
              <motion.circle cx="292" cy="76" r="6" fill="var(--accent)" initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ type: 'spring', stiffness: 400, damping: 12, delay: 1.6 }} />
            </svg>
            <div className={ui.rowSub}>
              {weeks > 0 ? `About ${weeks} weeks at ${profile.paceLbs} lb a week` : 'You are already at your goal. We will help you hold it.'}
            </div>
          </div>
        </Reveal>

        <div className={st.planGrid}>
          {[
            { icon: Beef, label: 'Protein', value: t.protein, unit: 'g', color: 'var(--protein)' },
            { icon: Droplet, label: 'Water', value: t.waterMl / 1000, unit: 'L', color: 'var(--water)', fmt: (n: number) => n.toFixed(1) },
            { icon: Dumbbell, label: 'Workouts', value: routinesFor(profile.equipment, profile.focus, { level: profile.level, length: profile.sessionLength, avoid: profile.avoid }).filter((r) => r.name !== 'Mobility Reset').reduce((n, r) => n + r.days.length, 0), unit: '/ wk', color: 'var(--teal)' },
          ].map((c, k) => (
            <Reveal i={4 + k} key={c.label} className={cx(ui.card, st.planCard)}>
              <c.icon size={18} color={c.color} />
              <div className={ui.rowSub}>{c.label}</div>
              <div className={st.planSmall}>
                <Num value={c.value} format={c.fmt} />
                <span>{c.unit}</span>
              </div>
            </Reveal>
          ))}
        </div>

        <Reveal i={6}>
          <div className={st.weekHead}>Your first week</div>
          <div className={st.weekList}>
            {routinesFor(profile.equipment, profile.focus, { level: profile.level, length: profile.sessionLength, avoid: profile.avoid }).map((r) => (
              <details key={r.name} className={cx(ui.card, st.wkCard)}>
                <summary>
                  <span className={st.wkDays}>{r.days.map((x) => WEEKDAYS_SHORT[x]).join(', ')}</span>
                  <span className={st.wkName}>{r.name}</span>
                  <span className={st.wkWhy}>{WHY[r.name] ?? ''}</span>
                  <span className={st.wkCount}>{r.items.length} moves</span>
                </summary>
                <ul>
                  {r.items.map((it) => {
                    const e = getExercise(it.exerciseId)
                    if (!e) return null
                    return (
                      <li key={it.exerciseId}>
                        {e.images[0] && <img src={imageUrl(e.images[0])} alt="" loading="lazy" />}
                        <span>{e.name}</span>
                        <em>
                          {it.sets} × {it.reps}
                        </em>
                      </li>
                    )
                  })}
                </ul>
              </details>
            ))}
          </div>
        </Reveal>

        {(tips.length > 0 || focusNote) && (
          <Reveal i={7}>
            <div className={cx(ui.card, st.tips)}>
              <div className={st.tipsHead}>Built around you</div>
              {focusNote && <p>Belly and face fat come off as your overall body fat drops. The deficit does that work, workouts protect your muscle.</p>}
              {tips.map((tip) => (
                <p key={tip}>{tip}</p>
              ))}
            </div>
          </Reveal>
        )}
        {t.floored && <p className={cx(st.planLine, ui.faint)}>Your target is set at the safe minimum, so progress may be a little slower than the pace you picked.</p>}

        <Reveal i={8} style={{ marginTop: 24 }}>
          <Button variant="accent" block onClick={finish}>
            Start my plan
          </Button>
          <p className={cx(ui.small, ui.faint)} style={{ textAlign: 'center', marginTop: 14 }}>
            Estimates, not medical advice. Check with a doctor if you have a health condition.
          </p>
        </Reveal>
      </div>
    )
  } else {
    const s = steps[i]
    screen = (
      <form
        className={st.step}
        onSubmit={(e) => {
          e.preventDefault()
          if (s.valid) next()
        }}
      >
        <h1 className={st.q}>{s.title}</h1>
        {s.sub && <p className={st.qSub}>{s.sub}</p>}
        <div className={st.body}>{s.body}</div>
        <div className={st.footer}>
          <Button type="submit" variant="primary" block disabled={!s.valid}>
            Continue
          </Button>
        </div>
      </form>
    )
  }

  return (
    <Page tone="ember" bare>
      {step > 0 && (
        <div className={st.top}>
          <IconButton aria-label="Back" onClick={() => setStep(step - 1)}>
            <ChevronLeft size={22} />
          </IconButton>
          {i < steps.length && (
            <>
              <div className={st.progress}>
                <motion.span animate={{ width: `${((i + 1) / steps.length) * 100}%` }} transition={{ type: 'spring', stiffness: 160, damping: 22 }} />
              </div>
              <span className={cx(ui.small, ui.faint, 'num')} style={{ width: 44, textAlign: 'right' }}>
                {i + 1}/{steps.length}
              </span>
            </>
          )}
        </div>
      )}
      <AnimatePresence mode="popLayout" initial={false} custom={dir}>
        <motion.div key={step} custom={dir} variants={slide} initial="initial" animate="animate" exit="exit" transition={{ type: 'spring', stiffness: 300, damping: 32 }}>
          {screen}
        </motion.div>
      </AnimatePresence>
    </Page>
  )
}
