import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useNavigate } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { AnimatePresence, motion } from 'motion/react'
import { ArrowUp, ChevronLeft, ExternalLink, ShoppingBag } from 'lucide-react'
import { db } from '../../db/db'
import { BarHeader, IconButton, Page, cx } from '../../components/ui'
import AiConnect from '../../components/AiConnect'
import { AiError, amazonSearch, askCoach, useAi, type CoachReply } from '../../lib/ai'
import { totals, useTargets } from '../../lib/profile'
import { addDays, dayKey } from '../../lib/date'
import { weightTrend } from '../../lib/trend'
import st from './Coach.module.css'

type Msg = { role: 'user' | 'coach'; text: string; products?: CoachReply['products'] }

const STARTERS = ['What should I eat for dinner to hit my protein?', 'What dumbbells should I buy for home?', 'My lower back hurts during crunches', 'Why isn’t the scale moving?']

export default function CoachPage() {
  const nav = useNavigate()
  const ai = useAi()
  const { profile, weight, t } = useTargets()
  const since = dayKey(addDays(new Date(), -7))
  const food = useLiveQuery(() => db.food.where('date').aboveOrEqual(since).toArray(), [since])
  const weights = useLiveQuery(() => db.weights.orderBy('date').toArray(), [])
  const [msgs, setMsgs] = useState<Msg[]>(() => JSON.parse(sessionStorage.getItem('coach') ?? '[]'))
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [connect, setConnect] = useState(false)
  const end = useRef<HTMLDivElement>(null)

  useEffect(() => {
    sessionStorage.setItem('coach', JSON.stringify(msgs))
    end.current?.scrollIntoView({ behavior: 'smooth', block: 'end' })
  }, [msgs, busy])

  const context = () => {
    if (!profile || !t) return 'No profile yet.'
    const today = totals((food ?? []).filter((f) => f.date === dayKey()))
    const byDay = new Map<string, number>()
    for (const f of food ?? []) if (f.date !== dayKey()) byDay.set(f.date, (byDay.get(f.date) ?? 0) + f.kcal * f.servings)
    const avg = byDay.size ? Math.round([...byDay.values()].reduce((a, b) => a + b, 0) / byDay.size) : null
    const tr = weightTrend(weights ?? [])
    const wk = tr.filter((p) => p.at >= addDays(new Date(), -14).getTime())
    const change = wk.length > 1 ? Math.round((wk[wk.length - 1].trend - wk[0].trend) * 10) / 10 : null
    return [
      `${profile.sex}, ${profile.age}, ${profile.heightCm} cm, weight ${weight} lb, goal ${profile.goalWeightLbs} lb, pace ${profile.paceLbs} lb a week`,
      `Targets: ${t.kcal} kcal, ${t.protein} g protein, ${t.waterMl} ml water`,
      `Today so far: ${Math.round(today.kcal)} kcal, ${Math.round(today.protein)} g protein`,
      avg ? `Average over the last ${byDay.size} logged days: ${avg} kcal` : 'No earlier days logged',
      change !== null ? `Trend weight change over 2 weeks: ${change} lb` : 'Not enough weigh-ins for a trend',
      `Equipment: ${profile.equipment}. Focus: ${profile.focus.join(', ') || 'none'}. Wants to protect: ${(profile.protect ?? []).join(', ') || 'nothing given'}`,
    ].join('\n')
  }

  const send = async (q = text) => {
    if (!q.trim() || busy) return
    if (!ai) return setConnect(true)
    const next: Msg[] = [...msgs, { role: 'user', text: q.trim() }]
    setMsgs(next)
    setText('')
    setErr('')
    setBusy(true)
    try {
      const r = await askCoach(next.slice(-12), context())
      setMsgs([...next, { role: 'coach', text: r.reply, products: r.products }])
    } catch (e) {
      setErr(e instanceof AiError ? e.message : 'Something went wrong. Try again.')
      if (e instanceof AiError && e.kind === 'key') setConnect(true)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Page tone="dusk">
      <BarHeader
        left={
          <IconButton aria-label="Back" onClick={() => nav(-1)}>
            <ChevronLeft size={20} />
          </IconButton>
        }
        title="Coach"
        right={
          msgs.length ? (
            <button type="button" className={st.clear} onClick={() => setMsgs([])}>
              Clear
            </button>
          ) : undefined
        }
      />

      {!msgs.length && (
        <div className={st.empty}>
          <h1>Ask anything about your plan</h1>
          <p>The coach sees your targets, what you’ve logged and your weight trend. It suggests gear only when you ask, and links are plain Amazon searches, not ads.</p>
          <div className={st.starters}>
            {STARTERS.map((s) => (
              <button key={s} type="button" onClick={() => send(s)}>
                {s}
              </button>
            ))}
          </div>
        </div>
      )}

      <div className={st.thread}>
        <AnimatePresence initial={false}>
          {msgs.map((m, i) => (
            <motion.div
              key={i}
              className={cx(st.msg, m.role === 'user' ? st.me : st.coach)}
              initial={{ opacity: 0, y: 12, filter: 'blur(6px)' }}
              animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
              transition={{ type: 'spring', stiffness: 260, damping: 26 }}
            >
              <p>{m.text}</p>
              {m.products?.map((p) => (
                <a key={p.name} className={st.product} href={amazonSearch(p.search)} target="_blank" rel="noreferrer">
                  <span className={st.bag}>
                    <ShoppingBag size={16} />
                  </span>
                  <span className={st.pText}>
                    <b>{p.name}</b>
                    <small>{p.why}</small>
                  </span>
                  <ExternalLink size={15} />
                </a>
              ))}
            </motion.div>
          ))}
        </AnimatePresence>
        {busy && (
          <div className={cx(st.msg, st.coach, st.typing)}>
            <i />
            <i />
            <i />
          </div>
        )}
        {err && (
          <p className={st.err} role="alert">
            {err}
          </p>
        )}
        <div ref={end} />
      </div>

      {createPortal(
        <form
          className={st.bar}
          onSubmit={(e) => {
            e.preventDefault()
            send()
          }}
        >
          <input value={text} onChange={(e) => setText(e.target.value)} placeholder={ai ? 'Ask the coach' : 'Connect an AI to start'} aria-label="Message" enterKeyHint="send" />
          <motion.button type="submit" whileTap={{ scale: 0.9 }} disabled={!text.trim() || busy} aria-label="Send">
            <ArrowUp size={18} strokeWidth={2.4} />
          </motion.button>
        </form>,
        document.body,
      )}
      <AiConnect
        open={connect}
        onClose={() => setConnect(false)}
        why="The coach runs on an AI you connect. Your key stays on this phone and is only sent to the company you pick, along with your targets and recent logs when you ask something."
      />
    </Page>
  )
}
