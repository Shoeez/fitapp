import { useMemo, useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { Check, ChevronLeft } from 'lucide-react'
import { db, uid } from '../../db/db'
import { replaceRoutines } from '../../db/seed'
import type { Equipment, Profile, Sex } from '../../db/types'
import { Button, IconButton, Page, cx, ui } from '../../components/ui'
import { TickGauge } from '../../components/gauges'
import { saveProfile } from '../../lib/profile'
import { saveSettings } from '../../lib/settings'
import { ACTIVITY, PACES, bmi, targets, weeksToGoal } from '../../lib/plan'
import { addDays, dayKey, fmtDate } from '../../lib/date'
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
  equipment: Equipment | null
}

function NumberField({ value, onChange, unit, placeholder }: { value: string; onChange: (v: string) => void; unit: string; placeholder: string }) {
  return (
    <label className={st.numField}>
      <input
        inputMode="decimal"
        value={value}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value.replace(',', '.').replace(/[^\d.]/g, '').slice(0, 5))}
        autoFocus
        className="num"
      />
      <span>{unit}</span>
    </label>
  )
}

function Option({ on, onClick, children, sub }: { on: boolean; onClick: () => void; children: ReactNode; sub?: string }) {
  return (
    <button type="button" className={cx(st.option, on && st.optionOn)} onClick={onClick} aria-pressed={on}>
      <div style={{ minWidth: 0, flex: 1 }}>
        <div className={st.optionLabel}>{children}</div>
        {sub && <div className={ui.rowSub}>{sub}</div>}
      </div>
      <span className={cx(st.radio, on && st.radioOn)}>{on && <Check size={14} strokeWidth={3} />}</span>
    </button>
  )
}

export default function Onboarding() {
  const nav = useNavigate()
  const [step, setStep] = useState(0)
  const [d, setD] = useState<Draft>({ name: '', sex: null, age: '', height: '', weight: '', goal: '', focus: [], activity: null, pace: 1, habits: [], equipment: null })
  const set = (patch: Partial<Draft>) => setD((x) => ({ ...x, ...patch }))
  const toggle = (k: 'focus' | 'habits', id: string) => set({ [k]: d[k].includes(id) ? d[k].filter((x) => x !== id) : [...d[k], id] } as Partial<Draft>)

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
      equipment: d.equipment,
      createdAt: Date.now(),
    }
  }, [d])

  const steps: { key: string; title: string; sub?: string; valid: boolean; body: ReactNode }[] = [
    {
      key: 'name',
      title: 'What should we call you?',
      valid: d.name.trim().length > 0,
      body: <input className={cx(ui.input, st.bigInput)} value={d.name} onChange={(e) => set({ name: e.target.value })} placeholder="First name" autoFocus maxLength={24} autoComplete="given-name" />,
    },
    {
      key: 'sex',
      title: 'Your sex',
      sub: 'Used only to estimate how many calories your body burns.',
      valid: !!d.sex,
      body: (
        <div className={st.options}>
          <Option on={d.sex === 'male'} onClick={() => set({ sex: 'male' })}>
            Male
          </Option>
          <Option on={d.sex === 'female'} onClick={() => set({ sex: 'female' })}>
            Female
          </Option>
        </div>
      ),
    },
    { key: 'age', title: 'How old are you?', valid: num(d.age) >= 14 && num(d.age) <= 100, body: <NumberField value={d.age} onChange={(v) => set({ age: v })} unit="years" placeholder="25" /> },
    { key: 'height', title: 'How tall are you?', valid: num(d.height) >= 120 && num(d.height) <= 230, body: <NumberField value={d.height} onChange={(v) => set({ height: v })} unit="cm" placeholder="175" /> },
    {
      key: 'weight',
      title: 'What do you weigh now?',
      sub: 'Your best guess is fine. You can update it any time.',
      valid: num(d.weight) >= 70 && num(d.weight) <= 700,
      body: <NumberField value={d.weight} onChange={(v) => set({ weight: v })} unit="lbs" placeholder="190" />,
    },
    {
      key: 'goal',
      title: 'What weight are you aiming for?',
      sub: d.height && num(d.goal) ? `That is a BMI of ${bmi(num(d.height), num(d.goal)).toFixed(1)}. A healthy range is about 18.5 to 25.` : 'Pick a first milestone. You can always set a new one later.',
      valid: num(d.goal) >= 70 && num(d.goal) < num(d.weight) + 50,
      body: <NumberField value={d.goal} onChange={(v) => set({ goal: v })} unit="lbs" placeholder={d.weight ? String(Math.round(num(d.weight) * 0.9)) : '170'} />,
    },
    {
      key: 'focus',
      title: 'What do you most want to lose?',
      sub: 'Fat comes off the whole body, not one spot, so no exercise targets a single area. Losing overall fat is what slims your face and stomach. We will track your waist so you can see the change.',
      valid: d.focus.length > 0,
      body: (
        <div className={st.chips}>
          {FOCUS.map((f) => (
            <button key={f.id} type="button" className={cx(st.chip, d.focus.includes(f.id) && st.chipOn)} onClick={() => toggle('focus', f.id)} aria-pressed={d.focus.includes(f.id)}>
              {f.label}
            </button>
          ))}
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
      sub: 'Slower is easier to stick with and keeps more muscle.',
      valid: true,
      body: (
        <div className={st.options}>
          {PACES.map((p) => (
            <Option key={p.value} on={d.pace === p.value} onClick={() => set({ pace: p.value })} sub={p.sub}>
              {p.label}
            </Option>
          ))}
        </div>
      ),
    },
    {
      key: 'habits',
      title: 'What does your eating look like?',
      sub: 'Pick everything that sounds like you. This shapes your tips.',
      valid: true,
      body: (
        <div className={st.chips}>
          {HABITS.map((f) => (
            <button key={f.id} type="button" className={cx(st.chip, d.habits.includes(f.id) && st.chipOn)} onClick={() => toggle('habits', f.id)} aria-pressed={d.habits.includes(f.id)}>
              {f.label}
            </button>
          ))}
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
  ]

  const finish = async () => {
    if (!profile) return
    const t = targets(profile, profile.startWeightLbs)
    await saveProfile(profile)
    await saveSettings({ name: d.name.trim(), heightCm: profile.heightCm, waterGoalMl: t.waterMl, weeklyGoal: 4 })
    const existing = await db.weights.where('date').equals(dayKey()).first()
    await db.weights.put({ id: existing?.id ?? uid(), date: dayKey(), lbs: profile.startWeightLbs, at: Date.now() })
    const done = await db.sessions.where('status').equals('done').count()
    if (done === 0) await replaceRoutines(profile.equipment)
    nav('/', { replace: true })
  }

  // intro
  if (step === 0)
    return (
      <Page tone="dawn" bare>
        <div className={st.intro}>
          <div className={st.introGauge}>
            <TickGauge value={0.68}>
              <span className={st.introKicker}>Day one</span>
            </TickGauge>
          </div>
          <h1 className={st.introTitle}>Let’s build your plan</h1>
          <p className={st.introSub}>A few questions to set your calorie target, protein, water and workouts. It takes about a minute and stays on this phone.</p>
          <Button variant="primary" block onClick={() => setStep(1)}>
            Get started
          </Button>
        </div>
      </Page>
    )

  const i = step - 1
  // plan summary
  if (i >= steps.length && profile) {
    const t = targets(profile, profile.startWeightLbs)
    const weeks = weeksToGoal(profile, profile.startWeightLbs, t.deficit)
    const goalDate = addDays(new Date(), weeks * 7)
    return (
      <Page tone="dawn" bare>
        <div className={st.top}>
          <IconButton aria-label="Back" onClick={() => setStep(step - 1)}>
            <ChevronLeft size={22} />
          </IconButton>
        </div>
        <p className={st.kicker}>Your plan, {d.name.trim()}</p>
        <TickGauge value={t.kcal / t.tdee} color="var(--gold)">
          <span className={cx(st.planNum, 'num')}>{fmtNumber(t.kcal)}</span>
          <span className={ui.muted}>calories a day</span>
        </TickGauge>
        <p className={st.planLine}>
          You burn about <b>{fmtNumber(t.tdee)}</b> a day. Eating {fmtNumber(t.kcal)} creates a {fmtNumber(t.deficit)} calorie deficit
          {weeks > 0 && (
            <>
              , which reaches <b>{profile.goalWeightLbs} lbs</b> around <b>{fmtDate(goalDate, { month: 'long', year: 'numeric' })}</b>
            </>
          )}
          .
        </p>
        {t.floored && <p className={cx(st.planLine, ui.faint)}>Your target is set at the safe minimum, so progress may be a little slower than the pace you picked.</p>}
        <div className={st.planGrid}>
          <div className={ui.card}>
            <div className={ui.rowSub}>Protein</div>
            <div className={cx(st.planSmall, 'num')}>
              {t.protein}
              <span className={ui.unit}>g</span>
            </div>
          </div>
          <div className={ui.card}>
            <div className={ui.rowSub}>Water</div>
            <div className={cx(st.planSmall, 'num')}>
              {(t.waterMl / 1000).toFixed(1)}
              <span className={ui.unit}>L</span>
            </div>
          </div>
          <div className={ui.card}>
            <div className={ui.rowSub}>Workouts</div>
            <div className={cx(st.planSmall, 'num')}>
              4<span className={ui.unit}>/ week</span>
            </div>
          </div>
        </div>
        <Button variant="accent" block onClick={finish}>
          Start my plan
        </Button>
        <p className={cx(ui.small, ui.faint)} style={{ textAlign: 'center', marginTop: 14 }}>
          Estimates, not medical advice. Check with a doctor if you have a health condition.
        </p>
      </Page>
    )
  }

  const s = steps[i]
  return (
    <Page tone="dawn" bare>
      <div className={st.top}>
        <IconButton aria-label="Back" onClick={() => setStep(step - 1)}>
          <ChevronLeft size={22} />
        </IconButton>
        <div className={st.progress}>
          <span style={{ width: `${((i + 1) / steps.length) * 100}%` }} />
        </div>
        <span className={cx(ui.small, ui.faint, 'num')} style={{ width: 44, textAlign: 'right' }}>
          {i + 1}/{steps.length}
        </span>
      </div>
      <form
        className={st.step}
        onSubmit={(e) => {
          e.preventDefault()
          if (s.valid) setStep(step + 1)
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
    </Page>
  )
}
