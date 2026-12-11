import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { useNavigate } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { useJournal } from '../../lib/journal'
import { AnimatePresence, motion } from 'motion/react'
import Markdown from 'react-markdown'
import { ArrowDown, ArrowUp, Check, ChevronLeft, Copy, ExternalLink, MoreHorizontal, PanelLeft, Plus, RotateCcw, Search, ShoppingBag, Sparkles, Bell, Dumbbell, Square, SquarePen, X } from 'lucide-react'
import { db, uid, type Chat, type ChatMsg } from '../../db/db'
import { cx, PUSH } from '../../components/ui'
import AiConnect from '../../components/AiConnect'
import { applyRoutine, describeAction, runLookup, toolContext, type RoutineAction } from '../../lib/coachTools'
import { calendarContext } from '../../lib/google'
import { AiError, amazonSearch, prepImage, splitProducts, streamCoach, useAi, type Img, type ReminderPlan } from '../../lib/ai'
import { enableReminders, loadReminders } from '../../lib/push'
import { totals, useTargets } from '../../lib/profile'
import { addDays, dayKey, fmtDate, startOfDay } from '../../lib/date'
import { weightTrend } from '../../lib/trend'
import { fmtNumber } from '../../lib/stats'
import st from './Coach.module.css'

const LAST = 'coachChat'
const titleFrom = (m: ChatMsg) => {
  const t = m.text.trim().replace(/\s+/g, ' ')
  return t ? t.slice(0, 44) + (t.length > 44 ? '…' : '') : 'Photo'
}
const src = (im: Img) => `data:${im.mime};base64,${im.data}`

const group = (t: number) => {
  const d = (startOfDay().getTime() - startOfDay(t).getTime()) / 864e5
  return d < 1 ? 'Today' : d < 2 ? 'Yesterday' : d < 7 ? 'Previous 7 days' : d < 30 ? 'Previous 30 days' : fmtDate(t, { month: 'long', year: 'numeric' })
}

export default function CoachPage() {
  const nav = useNavigate()
  const ai = useAi()
  const { profile, weight, t } = useTargets()
  const since = dayKey(addDays(new Date(), -7))
  const food = useLiveQuery(() => db.food.where('date').aboveOrEqual(since).toArray(), [since])
  const weights = useLiveQuery(() => db.weights.orderBy('date').toArray(), [])
  const chats = useLiveQuery(() => db.chats.orderBy('updatedAt').reverse().toArray(), [])
  const [chatId, setChatId] = useState<string | null>(() => sessionStorage.getItem(LAST))
  const chat = chats?.find((c) => c.id === chatId)
  const msgs = chat?.messages ?? []

  // a question handed over from another screen
  const [text, setText] = useState(() => {
    const d = sessionStorage.getItem('coachDraft') ?? ''
    sessionStorage.removeItem('coachDraft')
    return d
  })
  const [imgs, setImgs] = useState<Img[]>([])
  const [live, setLive] = useState<string | null>(null)
  const [looking, setLooking] = useState(false)
  const [err, setErr] = useState('')
  const [connect, setConnect] = useState(false)
  const [drawer, setDrawer] = useState(false)
  const [atEnd, setAtEnd] = useState(true)
  const [copied, setCopied] = useState<number | null>(null)
  const [kb, setKb] = useState(0)
  const abort = useRef<AbortController | null>(null)
  const end = useRef<HTMLDivElement>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const taRef = useRef<HTMLTextAreaElement>(null)

  useEffect(() => {
    if (chatId) sessionStorage.setItem(LAST, chatId)
    else sessionStorage.removeItem(LAST)
  }, [chatId])

  // keep the composer above the iPhone keyboard
  useEffect(() => {
    const vv = window.visualViewport
    if (!vv) return
    const on = () => setKb(Math.max(0, window.innerHeight - vv.height - vv.offsetTop))
    vv.addEventListener('resize', on)
    vv.addEventListener('scroll', on)
    return () => {
      vv.removeEventListener('resize', on)
      vv.removeEventListener('scroll', on)
    }
  }, [])

  useEffect(() => {
    const on = () => setAtEnd(window.innerHeight + window.scrollY > document.documentElement.scrollHeight - 160)
    window.addEventListener('scroll', on, { passive: true })
    return () => window.removeEventListener('scroll', on)
  }, [])

  useEffect(() => {
    if (atEnd) end.current?.scrollIntoView({ block: 'end' })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [msgs.length, live, chatId])

  const today = useMemo(() => totals((food ?? []).filter((f) => f.date === dayKey())), [food])
  const trend = useMemo(() => weightTrend(weights ?? []), [weights])

  const rem = useLiveQuery(() => loadReminders(), [])
  const journal = useJournal()
  const context = () => {
    if (!profile || !t) return 'No profile yet.'
    const byDay = new Map<string, number>()
    for (const f of food ?? []) if (f.date !== dayKey()) byDay.set(f.date, (byDay.get(f.date) ?? 0) + f.kcal * f.servings)
    const avg = byDay.size ? Math.round([...byDay.values()].reduce((a, b) => a + b, 0) / byDay.size) : null
    const wk = trend.filter((p) => p.at >= addDays(new Date(), -14).getTime())
    const change = wk.length > 1 ? Math.round((wk[wk.length - 1].trend - wk[0].trend) * 10) / 10 : null
    return [
      `${profile.sex}, ${profile.age}, ${profile.heightCm} cm, weight ${weight} lb, goal ${profile.goalWeightLbs} lb, pace ${profile.paceLbs} lb a week`,
      `Targets: ${t.kcal} kcal, ${t.protein} g protein, ${t.waterMl} ml water`,
      `Today so far: ${Math.round(today.kcal)} kcal, ${Math.round(today.protein)} g protein`,
      avg ? `Average over the last ${byDay.size} logged days: ${avg} kcal` : 'No earlier days logged',
      change !== null ? `Trend weight change over 2 weeks: ${change} lb` : 'Not enough weigh-ins for a trend',
      `Training: ${profile.level ?? 'some'} experience, ${profile.sessionLength ?? 'medium'} sessions, go easy on: ${(profile.avoid ?? []).join(', ') || 'nothing'}`,
      `Equipment: ${profile.equipment}. Focus: ${profile.focus.join(', ') || 'none'}. Wants to protect: ${(profile.protect ?? []).join(', ') || 'nothing given'}`,
      `Food habits: ${profile.habits.join(', ') || 'none given'}. What usually gets in the way: ${(profile.obstacles ?? []).join(', ') || 'not given'}`,
      journal
        ? (() => {
            const last = Array.from({ length: 7 }, (_, k) => dayKey(addDays(new Date(), -k))).map((d) => journal[d]).filter(Boolean)
            const avg = (k: 'sleep' | 'energy' | 'mood' | 'steps') => {
              const v = last.map((x) => x![k]).filter((x): x is number => x !== undefined)
              return v.length ? Math.round((v.reduce((a, b) => a + b, 0) / v.length) * 10) / 10 : null
            }
            return last.length ? `Last 7 days check-ins: sleep ${avg('sleep') ?? '?'} h, energy ${avg('energy') ?? '?'} of 5, mood ${avg('mood') ?? '?'} of 5, steps ${avg('steps') ?? '?'}` : ''
          })()
        : '',
      rem ? `Reminders are ${rem.on ? 'on' : 'off'}: ${JSON.stringify({ ...rem, on: undefined })}` : '',
    ]
      .filter(Boolean)
      .join('\n')
  }

  // prompts built from today's numbers
  const starters = useMemo(() => {
    const out: string[] = []
    if (t) {
      const left = Math.round(t.protein - today.protein)
      if (left > 20) out.push(`I still need ${left} g of protein today. What should I eat?`)
      const kcalLeft = Math.round(t.kcal - today.kcal)
      if (kcalLeft > 300) out.push(`Ideas for dinner under ${fmtNumber(Math.round(kcalLeft / 50) * 50)} kcal`)
    }
    out.push('How long have I trained in total?', 'Make my routines better for my equipment', 'Set up my reminders around my schedule', 'Why isn’t the scale moving?')
    return out.slice(0, 4)
  }, [t, today])

  const run = async (history: ChatMsg[], id: string, depth = 0): Promise<void> => {
    if (!ai) return setConnect(true)
    const ctrl = new AbortController()
    abort.current = ctrl
    setErr('')
    setLive('')
    let acc = ''
    let next: ChatMsg[] | null = null
    try {
      const [tools, cal] = await Promise.all([toolContext(), calendarContext()])
      const extra = cal ? `${tools}\n${cal}` : tools
      await streamCoach(
        history.map((m) => ({ role: m.role, text: m.text, images: m.images })),
        context() + '\n' + extra,
        (d) => {
          acc += d
          setLive(acc)
        },
        ctrl.signal,
      )
      // the coach asked for data, answer it and let it reply again
      const { lookups } = splitProducts(acc)
      if (lookups.length && depth < 3 && !ctrl.signal.aborted) {
        setLooking(true)
        const out = await Promise.all(lookups.slice(0, 4).map((q) => runLookup(q).catch(() => `${q.type}: lookup failed`)))
        next = [...history, { role: 'coach', text: acc, at: Date.now(), hidden: true }, { role: 'user', text: 'Results from the app, answer my last question with these:\n' + out.join('\n\n').slice(0, 12000), at: Date.now() + 1, hidden: true }]
      }
    } catch (e) {
      if (!ctrl.signal.aborted) {
        setErr(e instanceof AiError ? e.message : 'Something went wrong. Try again.')
        if (e instanceof AiError && e.kind === 'key') setConnect(true)
      }
    } finally {
      abort.current = null
      if (next) await db.chats.update(id, { messages: next, updatedAt: Date.now() })
      else if (acc.trim()) await db.chats.update(id, { messages: [...history, { role: 'coach', text: acc, at: Date.now() }], updatedAt: Date.now() })
      setLooking(false)
      setLive(null)
    }
    if (next) return run(next, id, depth + 1)
  }

  const send = async (q = text) => {
    if ((!q.trim() && !imgs.length) || live !== null) return
    if (!ai) return setConnect(true)
    const m: ChatMsg = { role: 'user', text: q.trim(), images: imgs.length ? imgs : undefined, at: Date.now() }
    let id = chatId
    let history: ChatMsg[]
    if (!id || !chat) {
      id = uid()
      history = [m]
      await db.chats.add({ id, title: titleFrom(m), createdAt: Date.now(), updatedAt: Date.now(), messages: history })
      setChatId(id)
    } else {
      history = [...msgs, m]
      await db.chats.update(id, { messages: history, updatedAt: Date.now() })
    }
    setText('')
    setImgs([])
    setAtEnd(true)
    if (taRef.current) taRef.current.style.height = ''
    setTimeout(() => end.current?.scrollIntoView({ behavior: 'smooth', block: 'end' }), 60)
    run(history, id)
  }

  const retry = async () => {
    if (!chat || live !== null) return
    const lastUser = msgs.map((m) => m.role === 'user' && !m.hidden).lastIndexOf(true)
    const history = msgs.slice(0, lastUser + 1)
    await db.chats.update(chat.id, { messages: history })
    run(history, chat.id)
  }

  const onFiles = async (files: FileList | null) => {
    if (!files) return
    const add: Img[] = []
    for (const f of [...files].slice(0, 4 - imgs.length)) {
      try {
        add.push(await prepImage(f))
      } catch {
        setErr('Couldn’t read that photo.')
      }
    }
    setImgs((x) => [...x, ...add])
  }

  const newChat = () => {
    abort.current?.abort()
    setChatId(null)
    setDrawer(false)
    setErr('')
  }

  const lastCoach = msgs.map((m) => m.role === 'coach' && !m.hidden).lastIndexOf(true)
  const liveBody = live !== null ? splitProducts(live).body : null

  return (
    <motion.div className={st.page} style={{ paddingBottom: 150 + kb }} {...PUSH}>
      <div className={st.glow} aria-hidden />
      <header className={st.head}>
        <button type="button" className={st.hBtn} onClick={() => nav(-1)} aria-label="Back">
          <ChevronLeft size={21} />
        </button>
        <button type="button" className={st.hBtn} onClick={() => setDrawer(true)} aria-label="Past chats">
          <PanelLeft size={19} />
        </button>
        <div className={st.hTitle}>{chat?.title ?? 'Coach'}</div>
        <button type="button" className={st.hBtn} onClick={newChat} aria-label="New chat">
          <SquarePen size={18} />
        </button>
      </header>

      {!msgs.length && live === null && (
        <div className={st.empty}>
          <div className={st.orb} aria-hidden>
            <Sparkles size={26} />
          </div>
          <h1>How can I help?</h1>
          {t && (
            <div className={st.today}>
              <div>
                <b className="num">{fmtNumber(Math.round(today.kcal))}</b>
                <span>of {fmtNumber(t.kcal)} kcal</span>
              </div>
              <div>
                <b className="num">{Math.round(today.protein)}</b>
                <span>of {t.protein} g protein</span>
              </div>
              <div>
                <b className="num">{trend.length ? trend[trend.length - 1].trend.toFixed(1) : (weight ?? '—')}</b>
                <span>lb trend</span>
              </div>
            </div>
          )}
          <p>The coach sees these numbers and your goal. You can send photos of food, gear or your form.</p>
          <div className={st.starters}>
            {starters.map((s) => (
              <button key={s} type="button" onClick={() => send(s)}>
                {s}
              </button>
            ))}
          </div>
        </div>
      )}

      <div className={st.thread}>
        {msgs.map((m, i) =>
          m.hidden ? null : m.role === 'user' ? (
            <motion.div key={m.at} className={st.me} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}>
              {m.images && (
                <div className={st.meImgs}>
                  {m.images.map((im, k) => (
                    <img key={k} src={src(im)} alt="Attached" />
                  ))}
                </div>
              )}
              {m.text && <p>{m.text}</p>}
            </motion.div>
          ) : (
            <CoachMsg key={m.at} text={m.text}>
              <div className={st.actions}>
                <button
                  type="button"
                  aria-label="Copy"
                  onClick={() => {
                    navigator.clipboard?.writeText(splitProducts(m.text).body)
                    setCopied(i)
                    setTimeout(() => setCopied(null), 1400)
                  }}
                >
                  {copied === i ? <Check size={15} /> : <Copy size={15} />}
                </button>
                {i === lastCoach && live === null && (
                  <button type="button" aria-label="Try again" onClick={retry}>
                    <RotateCcw size={15} />
                  </button>
                )}
              </div>
            </CoachMsg>
          ),
        )}
        {looking && (
          <div className={st.looking}>
            <Search size={14} /> Checking your data…
          </div>
        )}
        {liveBody !== null &&
          (liveBody ? (
            <CoachMsg text={live!} streaming />
          ) : (
            <div className={st.typing} aria-label="Coach is thinking">
              <i />
              <i />
              <i />
            </div>
          ))}
        {err && (
          <div className={st.err} role="alert">
            {err}
            {msgs.length > 0 && msgs[msgs.length - 1].role === 'user' && (
              <button type="button" onClick={retry}>
                Try again
              </button>
            )}
          </div>
        )}
        <div ref={end} />
      </div>

      {createPortal(
        <div className={st.dock} style={{ bottom: kb }}>
          <AnimatePresence>
            {!atEnd && msgs.length > 0 && (
              <motion.button
                type="button"
                className={st.toEnd}
                initial={{ opacity: 0, scale: 0.8 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.8 }}
                onClick={() => end.current?.scrollIntoView({ behavior: 'smooth', block: 'end' })}
                aria-label="Scroll to newest"
              >
                <ArrowDown size={17} />
              </motion.button>
            )}
          </AnimatePresence>
          <form
            className={st.bar}
            onSubmit={(e) => {
              e.preventDefault()
              send()
            }}
          >
            {imgs.length > 0 && (
              <div className={st.attach}>
                {imgs.map((im, k) => (
                  <div key={k} className={st.thumb}>
                    <img src={src(im)} alt="" />
                    <button type="button" aria-label="Remove photo" onClick={() => setImgs((x) => x.filter((_, j) => j !== k))}>
                      <X size={12} strokeWidth={3} />
                    </button>
                  </div>
                ))}
              </div>
            )}
            <div className={st.row}>
              <button type="button" className={st.plus} onClick={() => (ai ? fileRef.current?.click() : setConnect(true))} aria-label="Add a photo">
                <Plus size={20} />
              </button>
              <textarea
                ref={taRef}
                rows={1}
                value={text}
                onChange={(e) => {
                  setText(e.target.value)
                  e.target.style.height = ''
                  e.target.style.height = Math.min(140, e.target.scrollHeight) + 'px'
                }}
                onKeyDown={(e) => {
                  // enter sends on a keyboard, on a phone it makes a new line
                  if (e.key === 'Enter' && !e.shiftKey && !('ontouchstart' in window)) {
                    e.preventDefault()
                    send()
                  }
                }}
                placeholder={ai ? 'Ask the coach' : 'Connect an AI to start'}
                aria-label="Message"
              />
              {live !== null ? (
                <motion.button type="button" className={st.send} whileTap={{ scale: 0.9 }} onClick={() => abort.current?.abort()} aria-label="Stop">
                  <Square size={13} fill="currentColor" />
                </motion.button>
              ) : (
                <motion.button type="submit" className={st.send} whileTap={{ scale: 0.9 }} disabled={!text.trim() && !imgs.length} aria-label="Send">
                  <ArrowUp size={18} strokeWidth={2.4} />
                </motion.button>
              )}
            </div>
            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              multiple
              hidden
              onChange={(e) => {
                onFiles(e.target.files)
                e.target.value = ''
              }}
            />
          </form>
          <div className={st.note}>Coach can get things wrong and isn’t a doctor.</div>
        </div>,
        document.body,
      )}

      {createPortal(
        <AnimatePresence>
          {drawer && (
            <History
              chats={chats ?? []}
              current={chatId}
              onPick={(id) => {
                setChatId(id)
                setDrawer(false)
                setErr('')
                setAtEnd(true)
              }}
              onNew={newChat}
              onClose={() => setDrawer(false)}
            />
          )}
        </AnimatePresence>,
        document.body,
      )}

      <AiConnect open={connect} onClose={() => setConnect(false)} why="The coach runs on an AI you connect. Your key stays on this phone and is only sent to the company you pick, with your targets and recent logs when you ask something." />
    </motion.div>
  )
}

const t12 = (t: string) => {
  const [h, m] = t.split(':').map(Number)
  return `${((h + 11) % 12) + 1}${m ? ':' + String(m).padStart(2, '0') : ''}${h < 12 ? 'am' : 'pm'}`
}
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

// the coach's suggested schedule, applied with one tap
function ReminderCard({ plan }: { plan: ReminderPlan }) {
  const [state, setState] = useState<'idle' | 'busy' | 'done' | string>('idle')
  const rows: [string, string][] = []
  for (const k of ['weigh', 'breakfast', 'lunch', 'snack', 'dinner'] as const) if (plan[k]) rows.push([k === 'weigh' ? 'Weigh in' : k[0].toUpperCase() + k.slice(1), t12(plan[k]!)])
  if (plan.water) rows.push(['Water', `every ${plan.water.every}h, ${t12(plan.water.from)} to ${t12(plan.water.to)}`])
  if (plan.workout) rows.push(['Workout', `${t12(plan.workout.time)}, ${plan.workout.days.map((d) => DAYS[d]).join(' ')}`])
  return (
    <div className={st.remCard}>
      <div className={st.remHead}>
        <Bell size={16} /> Reminder plan
      </div>
      {rows.map(([k, v]) => (
        <div key={k} className={st.remRow}>
          <span>{k}</span>
          <b>{v}</b>
        </div>
      ))}
      <button
        type="button"
        className={st.remBtn}
        disabled={state === 'busy' || state === 'done'}
        onClick={async () => {
          setState('busy')
          try {
            const cur = await loadReminders()
            const next = { ...cur, breakfast: null, lunch: null, dinner: null, snack: null, weigh: null, water: null, workout: null, ...plan, on: true }
            const settings = (await db.kv.get('settings'))?.value as { waterGoalMl?: number } | undefined
            const where = await enableReminders(next, settings?.waterGoalMl ?? 2500)
            setState(where === 'server' ? 'done' : 'Saved. Scheduled notifications start once the reminder server is set up in Settings.')
          } catch (e) {
            setState(e instanceof Error ? e.message : 'Couldn’t turn reminders on')
          }
        }}
      >
        {state === 'done' ? (
          <>
            <Check size={16} /> Reminders set
          </>
        ) : state === 'busy' ? (
          'Setting up…'
        ) : (
          'Use this schedule'
        )}
      </button>
      {state !== 'idle' && state !== 'busy' && state !== 'done' && <p className={st.remErr}>{state}</p>}
    </div>
  )
}

// routine changes the coach suggested, applied with one tap
function RoutineCard({ actions }: { actions: RoutineAction[] }) {
  const [state, setState] = useState<'idle' | 'busy' | string[]>('idle')
  const nav = useNavigate()
  return (
    <div className={st.remCard}>
      <div className={st.remHead}>
        <Dumbbell size={16} /> Routine changes
      </div>
      {actions.map((a, i) => (
        <div key={i} className={st.remRow} style={{ display: 'block' }}>
          <b style={{ fontWeight: 500 }}>{describeAction(a)}</b>
        </div>
      ))}
      {Array.isArray(state) ? (
        <>
          <p className={st.remErr} style={{ color: 'var(--text-2)' }}>{state.join('. ')}</p>
          <button type="button" className={st.remBtn} onClick={() => nav('/train')}>
            <Check size={16} /> Done, open Train
          </button>
        </>
      ) : (
        <button
          type="button"
          className={st.remBtn}
          disabled={state === 'busy'}
          onClick={async () => {
            setState('busy')
            const out: string[] = []
            for (const a of actions) out.push(await applyRoutine(a).catch(() => `Couldn’t change ${a.name}`))
            setState(out)
          }}
        >
          {state === 'busy' ? 'Updating…' : 'Apply to my routines'}
        </button>
      )}
    </div>
  )
}

function CoachMsg({ text, streaming, children }: { text: string; streaming?: boolean; children?: ReactNode }) {
  const { body, products, reminders, routines } = splitProducts(text)
  return (
    <div className={st.coach}>
      <div className={cx(st.md, streaming && st.caret)}>
        <Markdown>{body}</Markdown>
      </div>
      {!streaming &&
        products.map((p) => (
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
      {!streaming && products.length > 0 && <div className={st.adNote}>Plain Amazon searches, not ads</div>}
      {!streaming && reminders && <ReminderCard plan={reminders} />}
      {!streaming && routines.length > 0 && <RoutineCard actions={routines} />}
      {children}
    </div>
  )
}

function History({ chats, current, onPick, onNew, onClose }: { chats: Chat[]; current: string | null; onPick: (id: string) => void; onNew: () => void; onClose: () => void }) {
  const [q, setQ] = useState('')
  const [menu, setMenu] = useState<string | null>(null)
  const [renaming, setRenaming] = useState<{ id: string; v: string } | null>(null)
  const needle = q.trim().toLowerCase()
  const list = needle ? chats.filter((c) => (c.title + ' ' + c.messages.map((m) => m.text).join(' ')).toLowerCase().includes(needle)) : chats
  const groups: [string, Chat[]][] = []
  for (const c of list) {
    const g = group(c.updatedAt)
    const last = groups[groups.length - 1]
    if (last && last[0] === g) last[1].push(c)
    else groups.push([g, [c]])
  }
  return (
    <>
      <motion.div className={st.scrim} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose} />
      <motion.aside
        className={st.drawer}
        initial={{ x: '-100%' }}
        animate={{ x: 0 }}
        exit={{ x: '-100%' }}
        transition={{ type: 'spring', stiffness: 380, damping: 38 }}
        drag="x"
        dragConstraints={{ left: 0, right: 0 }}
        dragElastic={{ left: 0.4, right: 0 }}
        onDragEnd={(_, i) => {
          if (i.offset.x < -80) onClose()
        }}
        aria-label="Past chats"
      >
        <div className={st.dHead}>
          <b>Chats</b>
          <button type="button" className={st.dNew} onClick={onNew}>
            <SquarePen size={16} /> New chat
          </button>
        </div>
        <div className={st.dList}>
          {!list.length && <p className={st.dEmpty}>{q ? 'Nothing matches.' : 'Your chats will show up here.'}</p>}
          {groups.map(([g, cs]) => (
            <div key={g}>
              <div className={st.dGroup}>{g}</div>
              {cs.map((c) =>
                renaming?.id === c.id ? (
                  <input
                    key={c.id}
                    className={st.dRename}
                    autoFocus
                    value={renaming.v}
                    onChange={(e) => setRenaming({ id: c.id, v: e.target.value })}
                    onBlur={() => {
                      if (renaming.v.trim()) db.chats.update(c.id, { title: renaming.v.trim().slice(0, 60) })
                      setRenaming(null)
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') (e.target as HTMLInputElement).blur()
                    }}
                    aria-label="Chat name"
                  />
                ) : (
                  <div key={c.id} className={cx(st.dRow, c.id === current && st.dOn)}>
                    <button type="button" className={st.dPick} onClick={() => onPick(c.id)}>
                      {c.title}
                    </button>
                    <button type="button" className={st.dMore} aria-label={`Options for ${c.title}`} onClick={() => setMenu(menu === c.id ? null : c.id)}>
                      <MoreHorizontal size={16} />
                    </button>
                    {menu === c.id && (
                      <div className={st.dMenu}>
                        <button
                          type="button"
                          onClick={() => {
                            setRenaming({ id: c.id, v: c.title })
                            setMenu(null)
                          }}
                        >
                          Rename
                        </button>
                        <button
                          type="button"
                          className={st.dDel}
                          onClick={() => {
                            db.chats.delete(c.id)
                            setMenu(null)
                            if (c.id === current) onNew()
                          }}
                        >
                          Delete
                        </button>
                      </div>
                    )}
                  </div>
                ),
              )}
            </div>
          ))}
        </div>
        <label className={st.dSearch}>
          <Search size={16} />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search chats" aria-label="Search chats" />
        </label>
      </motion.aside>
    </>
  )
}
