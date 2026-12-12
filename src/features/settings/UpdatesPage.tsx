import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { AnimatePresence, motion } from 'motion/react'
import { ChartColumn, Check, ChevronDown, ChevronLeft, Dumbbell, Flag, HeartPulse, House, RefreshCw, Settings, Smartphone, Sparkles, Utensils } from 'lucide-react'
import { BarHeader, Button, Chips, IconButton, Page, cx } from '../../components/ui'
import { Reveal } from '../../components/motion'
import { CHANGELOG, LATEST, type Area, type Kind } from '../../data/changelog'
import { BUILD, applyUpdate, checkNow, useWaiting } from '../../lib/updates'
import st from './Updates.module.css'

const AREA: Record<Area, { icon: typeof House; color: string }> = {
  Home: { icon: House, color: 'var(--accent)' },
  Food: { icon: Utensils, color: 'var(--food)' },
  Train: { icon: Dumbbell, color: 'var(--teal)' },
  Report: { icon: ChartColumn, color: 'var(--sleep)' },
  Coach: { icon: Sparkles, color: 'var(--gold)' },
  Health: { icon: HeartPulse, color: 'var(--pink)' },
  Intro: { icon: Flag, color: 'var(--accent)' },
  Settings: { icon: Settings, color: 'var(--text-2)' },
  App: { icon: Smartphone, color: 'var(--water)' },
}

const KIND: Record<Kind, string> = { new: 'New', better: 'Better', fix: 'Fix' }

type Filter = 'all' | Kind
const FILTERS: { id: Filter; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'new', label: 'New' },
  { id: 'better', label: 'Improved' },
  { id: 'fix', label: 'Fixed' },
]

const fmt = (d: string) => new Date(d + 'T12:00').toLocaleDateString(undefined, { month: 'short', day: 'numeric' })

function CheckButton() {
  const waiting = useWaiting()
  const [state, setState] = useState<'idle' | 'checking' | 'latest'>('idle')
  if (waiting)
    return (
      <Button small onClick={applyUpdate}>
        Install update
      </Button>
    )
  if (state === 'latest')
    return (
      <span className={st.latest}>
        <Check size={15} /> Up to date
      </span>
    )
  return (
    <Button
      small
      variant="secondary"
      disabled={state === 'checking'}
      onClick={async () => {
        setState('checking')
        const found = await checkNow().catch(() => false)
        setState(found ? 'idle' : 'latest')
      }}
    >
      <RefreshCw size={14} className={cx(state === 'checking' && st.spin)} /> {state === 'checking' ? 'Checking' : 'Check'}
    </Button>
  )
}

export default function UpdatesPage() {
  const nav = useNavigate()
  const [filter, setFilter] = useState<Filter>('all')
  const [all, setAll] = useState(false)

  const counts = useMemo(() => {
    const items = CHANGELOG.flatMap((r) => r.items)
    return { releases: CHANGELOG.length, new: items.filter((i) => i.kind === 'new').length, fix: items.filter((i) => i.kind === 'fix').length }
  }, [])

  const list = useMemo(() => CHANGELOG.map((r) => ({ ...r, items: r.items.filter((i) => filter === 'all' || i.kind === filter) })).filter((r) => r.items.length), [filter])
  const shown = all ? list : list.slice(0, 3)

  return (
    <Page tone="graphite" push>
      <BarHeader
        left={
          <IconButton aria-label="Back" onClick={() => nav(-1)}>
            <ChevronLeft size={22} />
          </IconButton>
        }
        title="Updates"
      />

      <Reveal className={st.hero}>
        <div className={st.heroGlow} aria-hidden />
        <div className={st.heroTop}>
          <span className={st.badge}>
            <Sparkles size={13} /> Latest · v{LATEST.version}
          </span>
          <span className={st.heroDate}>{fmt(LATEST.date)}</span>
        </div>
        <h2 className={st.heroTitle}>{LATEST.title}</h2>
        <div className={st.stats}>
          <div>
            <b>{counts.releases}</b>
            <span>updates</span>
          </div>
          <div>
            <b>{counts.new}</b>
            <span>new features</span>
          </div>
          <div>
            <b>{counts.fix}</b>
            <span>fixes</span>
          </div>
        </div>
        <div className={st.heroFoot}>
          <span className={st.build}>
            <Smartphone size={13} /> This phone · {BUILD.sha}
          </span>
          <CheckButton />
        </div>
      </Reveal>

      <div className={st.filters}>
        <Chips items={FILTERS} value={filter} onChange={(f) => setFilter(f)} />
      </div>

      <ol className={st.timeline}>
        <AnimatePresence initial={false}>
          {shown.map((r, ri) => (
            <motion.li key={r.version} className={st.release} layout initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ type: 'spring', stiffness: 320, damping: 30, delay: Math.min(ri, 4) * 0.04 }}>
              <span className={cx(st.dot, r === shown[0] && r.version === LATEST.version && st.dotNow)} aria-hidden />
              <div className={st.card}>
                <div className={st.cardTop}>
                  <span className={st.ver}>v{r.version}</span>
                  <span className={st.date}>{fmt(r.date)}</span>
                </div>
                <h3 className={st.cardTitle}>{r.title}</h3>
                <ul className={st.items}>
                  {r.items.map((it, i) => {
                    const a = AREA[it.area]
                    const Icon = a.icon
                    return (
                      <li key={i} className={st.item}>
                        <span className={st.icon} style={{ color: a.color, background: `color-mix(in srgb, ${a.color} 14%, transparent)` }}>
                          <Icon size={15} />
                        </span>
                        <span className={st.text}>
                          <span className={st.meta}>
                            <span className={cx(st.kind, st[it.kind])}>{KIND[it.kind]}</span>
                            <span className={st.area}>{it.area}</span>
                          </span>
                          {it.text}
                        </span>
                      </li>
                    )
                  })}
                </ul>
              </div>
            </motion.li>
          ))}
        </AnimatePresence>
      </ol>

      {list.length > 3 && (
        <motion.button type="button" className={st.more} onClick={() => setAll(!all)} whileTap={{ scale: 0.97 }}>
          {all ? 'Show less' : `Show ${list.length - 3} older updates`}
          <ChevronDown size={16} className={cx(st.chev, all && st.chevUp)} />
        </motion.button>
      )}

      <p className={st.foot}>FitApp started on {fmt(CHANGELOG[CHANGELOG.length - 1].date)}. New updates install the next time you open the app.</p>
    </Page>
  )
}
