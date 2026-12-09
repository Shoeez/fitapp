import { Link, useNavigate } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { ChevronRight, Plus, Search, Zap, MessageCircle } from 'lucide-react'
import { db } from '../../db/db'
import { CATEGORIES, EXERCISES, getExercise, imageUrl } from '../../db/exercises'
import { getActiveSession, startSession } from '../../db/sessions'
import type { Routine } from '../../db/types'
import { Button, Empty, Header, IconButton, Page, Section, ui, cx } from '../../components/ui'
import { Reveal } from '../../components/motion'
import { motion } from 'motion/react'
import { daysLabel } from '../../lib/date'
import st from './Train.module.css'

const MLink = motion.create(Link)

export default function TrainPage() {
  const nav = useNavigate()
  const routines = useLiveQuery(() => db.routines.orderBy('order').toArray(), [])
  const active = useLiveQuery(() => getActiveSession(), [])

  const start = async (r: Routine | null) => {
    await startSession(r)
    nav('/workout')
  }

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
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontWeight: 600 }}>Resume workout</div>
            <div className={ui.rowSub}>{active.name}</div>
          </div>
          <ChevronRight size={20} />
        </Link>
      )}

      <div className={ui.stack}>
        {routines?.length === 0 && (
          <Empty title="No routines yet">
            <p style={{ marginBottom: 16 }}>Build one from the exercise library.</p>
            <Button onClick={() => nav('/train/routine/new')}>Create routine</Button>
          </Empty>
        )}
        {routines?.map((r, i) => (
          <Reveal i={i} key={r.id} className={cx(ui.card, st.routine)}>
            <button type="button" className={st.routineMain} onClick={() => nav(`/train/routine/${r.id}`)}>
              <div className={st.thumbs}>
                {r.items.slice(0, 3).map((it, i) => {
                  const e = getExercise(it.exerciseId)
                  return e ? <img key={i} src={imageUrl(e.images[0])} alt="" loading="lazy" /> : null
                })}
              </div>
              <div className={st.routineName}>{r.name}</div>
              <div className={ui.rowSub}>
                {daysLabel(r.days)} · {r.items.length} exercise{r.items.length === 1 ? '' : 's'}
              </div>
            </button>
            <div className={st.routineActions}>
              <Button small variant="secondary" onClick={() => nav(`/train/routine/${r.id}`)}>
                Edit
              </Button>
              <Button small variant="accent" onClick={() => start(r)} disabled={!!active || !r.items.length}>
                Start
              </Button>
            </div>
          </Reveal>
        ))}
        <button type="button" className={cx(ui.card, ui.cardPress, st.quick)} onClick={() => start(null)} disabled={!!active}>
          <span className={ui.iconCircle}>
            <Zap size={18} />
          </span>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontWeight: 600 }}>Quick workout</div>
            <div className={ui.rowSub}>Start empty and add exercises as you go</div>
          </div>
          <ChevronRight size={18} color="var(--text-3)" />
        </button>
      </div>

      <Section title="Exercise library" link={<Link to="/train/library">See all</Link>}>
        <div className={st.cats}>
          {CATEGORIES.map((c, i) => (
            <MLink
              key={c.id}
              initial={{ opacity: 0, scale: 0.92 }}
              animate={{ opacity: 1, scale: 1 }}
              whileTap={{ scale: 0.95 }}
              transition={{ type: 'spring', stiffness: 300, damping: 22, delay: 0.2 + i * 0.03 }}
              to={`/train/library?c=${c.id}`}
              className={cx(ui.card, ui.cardPress, st.cat)}
            >
              <span className={st.catName}>{c.label}</span>
              <span className={ui.rowSub}>{EXERCISES.filter((e) => e.category === c.id).length}</span>
            </MLink>
          ))}
        </div>
      </Section>
    </Page>
  )
}
