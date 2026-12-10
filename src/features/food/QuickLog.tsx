import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, motion } from 'motion/react'
import { ArrowUp, Camera, Droplet, Mic, Minus, Plus, Search, Sparkles, X } from 'lucide-react'
import { db, uid } from '../../db/db'
import type { MealType } from '../../db/types'
import { mealForNow, parseQuickLog, type Parsed } from '../../lib/quicklog'
import { fmtNumber } from '../../lib/stats'
import { Button, Sheet, cx } from '../../components/ui'
import { MEALS } from './AddFoodSheet'
import AiConnect from '../../components/AiConnect'
import { AiError, analyzeMeal, prepImage, useAi, type AiMeal } from '../../lib/ai'
import st from './QuickLog.module.css'

type SR = {
  start: () => void
  stop: () => void
  abort: () => void
  onresult: (e: { results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void
  onend: () => void
  onerror: (e: { error: string }) => void
  interimResults: boolean
  continuous: boolean
  lang: string
}
const Speech =
  (
    window as unknown as {
      SpeechRecognition?: new () => SR
      webkitSpeechRecognition?: new () => SR
    }
  ).SpeechRecognition ?? (window as unknown as { webkitSpeechRecognition?: new () => SR }).webkitSpeechRecognition

const EXAMPLES = ['2 eggs, toast and a latte', 'chicken biryani and a coke', '3 slices of pizza, 2 glasses of water', 'protein shake and a banana']

// type or say what you ate, we split it into foods and water and you confirm
export default function QuickLog({ date, onSearch }: { date: string; onSearch: (q: string) => void }) {
  const [text, setText] = useState('')
  const [hint, setHint] = useState(0)
  const [listening, setListening] = useState(false)
  const [items, setItems] = useState<Parsed[] | null>(null)
  const [water, setWater] = useState(0)
  const [meal, setMeal] = useState<MealType>(mealForNow())
  const rec = useRef<SR | null>(null)

  useEffect(() => {
    const t = setInterval(() => setHint((h) => (h + 1) % EXAMPLES.length), 3200)
    return () => clearInterval(t)
  }, [])

  const ai = useAi()
  const [busy, setBusy] = useState<'photo' | 'text' | null>(null)
  const [aiErr, setAiErr] = useState('')
  const [note, setNote] = useState('')
  const [connect, setConnect] = useState(false)
  const [fix, setFix] = useState('')
  const lastImg = useRef<{ data: string; mime: string } | undefined>(undefined)
  const lastText = useRef('')
  const camRef = useRef<HTMLInputElement>(null)
  const forced = useRef<MealType | null>(null)
  const textRef = useRef<HTMLInputElement>(null)

  // meal cards and the add sheet ask for a photo of a set meal
  useEffect(() => {
    const on = (e: Event) => {
      const m = (e as CustomEvent<MealType>).detail
      if (!ai) return setConnect(true)
      forced.current = m
      setMeal(m)
      camRef.current?.click()
    }
    const say = (e: Event) => {
      forced.current = (e as CustomEvent<MealType>).detail
      setMeal(forced.current)
      textRef.current?.scrollIntoView({ block: 'center' })
      textRef.current?.focus()
    }
    window.addEventListener('food-photo', on)
    window.addEventListener('food-describe', say)
    return () => {
      window.removeEventListener('food-photo', on)
      window.removeEventListener('food-describe', say)
    }
  }, [ai])

  const fromAi = (m: AiMeal) => {
    setItems(
      m.items.map((i) => ({
        text: i.name,
        food: { name: i.name, serving: i.amount, kcal: Math.round(i.kcal), protein: Math.round(i.protein), carbs: Math.round(i.carbs), fat: Math.round(i.fat), group: 'ai' },
        servings: 1,
        ask: i.question && i.options?.length ? { q: i.question, options: i.options } : undefined,
      })),
    )
    setWater(Math.max(0, Math.round(m.water_ml || 0)))
    if (forced.current) setMeal(forced.current)
    else if (m.meal !== 'unknown') setMeal(m.meal)
    setNote(m.note)
  }

  const ruleBased = (t: string) => {
    const r = parseQuickLog(t)
    setItems(r.items)
    setWater(r.waterMl)
    setMeal(r.meal ?? mealForNow())
    setNote('')
  }

  const run = async (t = text, img?: { data: string; mime: string }) => {
    if (!t.trim() && !img) return
    setAiErr('')
    lastText.current = t
    lastImg.current = img
    if (!ai) return ruleBased(t)
    setBusy(img ? 'photo' : 'text')
    try {
      fromAi(await analyzeMeal({ text: t.trim() || undefined, image: img }))
    } catch (e) {
      setAiErr(e instanceof AiError ? e.message : 'The AI couldn’t read that.')
      if (e instanceof AiError && e.kind === 'key') setConnect(true)
      // typed meals still work without the AI
      if (!img) ruleBased(t)
    } finally {
      setBusy(null)
    }
  }

  const onPhoto = async (f: File | undefined) => {
    if (!f) return
    try {
      await run(text, await prepImage(f))
    } catch (e) {
      setAiErr(e instanceof AiError ? e.message : 'Couldn’t read that photo.')
    }
  }

  const refine = () => {
    if (!fix.trim()) return
    const t = `${lastText.current ? `${lastText.current}. ` : ''}Correction: ${fix.trim()}`
    setFix('')
    run(t, lastImg.current)
  }

  const pickOption = (k: number, o: { label: string; kcal: number; protein: number }) =>
    setItems((xs) =>
      xs!.map((x, j) => {
        if (j !== k || !x.food) return x
        const r = x.food.kcal ? o.kcal / x.food.kcal : 1
        return {
          ...x,
          chose: o.label,
          food: { ...x.food, kcal: Math.round(o.kcal), protein: Math.round(o.protein), carbs: Math.round(x.food.carbs * r), fat: Math.round(x.food.fat * r) },
        }
      }),
    )

  const [heard, setHeard] = useState('')
  const [micErr, setMicErr] = useState('')
  const said = useRef('')
  const cancelled = useRef(false)
  const quiet = useRef(0)

  const stopListening = (keep: boolean) => {
    cancelled.current = !keep
    clearTimeout(quiet.current)
    try {
      if (keep) rec.current?.stop()
      else rec.current?.abort()
    } catch {
      // already stopped
    }
    // some browsers never fire onend after an error, so close the panel ourselves
    window.setTimeout(() => {
      if (rec.current) finish()
    }, 700)
  }

  const finish = () => {
    rec.current = null
    setListening(false)
    const t = said.current.trim()
    if (t && !cancelled.current) {
      setText(t)
      run(t)
    }
  }

  const listen = () => {
    setMicErr('')
    if (!Speech) {
      setMicErr('Voice isn’t supported in this browser. Tap the box and use the mic on your keyboard instead.')
      return
    }
    if (listening) return stopListening(true)
    const r = new Speech()
    r.lang = navigator.language || 'en-US'
    r.interimResults = true
    r.continuous = true
    said.current = ''
    cancelled.current = false
    setHeard('')
    r.onresult = (e) => {
      said.current = Array.from(e.results)
        .map((x) => x[0].transcript)
        .join(' ')
      setHeard(said.current)
      // stop by itself after a short pause
      clearTimeout(quiet.current)
      quiet.current = window.setTimeout(() => stopListening(true), 1800)
    }
    r.onerror = (e) => {
      if (e.error === 'not-allowed' || e.error === 'service-not-allowed')
        setMicErr('The microphone is blocked. On iPhone go to Settings, Safari, Microphone and allow it, or use the mic on your keyboard.')
      else if (e.error === 'no-speech') setMicErr('Didn’t catch that. Try again a little closer.')
      else if (e.error !== 'aborted') setMicErr('Voice stopped working. You can type it, or use the mic on your keyboard.')
    }
    r.onend = finish
    rec.current = r
    setListening(true)
    try {
      r.start()
    } catch {
      setListening(false)
      setMicErr('Couldn’t start the microphone. Try again.')
    }
  }

  useEffect(() => () => rec.current?.abort(), [])

  const setCount = (k: number, n: number) =>
    setItems((xs) =>
      xs!.map((x, j) =>
        j === k
          ? {
              ...x,
              servings: Math.max(0.25, Math.round(n * (x.per ?? 1) * 4) / 4),
              guessed: false,
              picked: n,
            }
          : x,
      ),
    )

  const found = items?.filter((i) => i.food) ?? []
  const missing = items?.filter((i) => !i.food) ?? []
  const kcal = found.reduce((n, i) => n + i.food!.kcal * i.servings, 0)

  const save = async () => {
    const now = Date.now()
    await db.food.bulkAdd(
      found.map((i, k) => ({
        id: uid(),
        date,
        meal,
        name: i.food!.name,
        serving: i.food!.serving,
        servings: i.servings,
        kcal: i.food!.kcal,
        protein: i.food!.protein,
        carbs: i.food!.carbs,
        fat: i.food!.fat,
        at: now + k,
      })),
    )
    if (water) {
      const cur = await db.water.get(date)
      await db.water.put({ date, ml: (cur?.ml ?? 0) + water })
    }
    navigator.vibrate?.(10)
    setItems(null)
    setText('')
  }

  const bump = (k: number, d: number) =>
    setItems((xs) =>
      xs!.map((x, j) =>
        j === k
          ? {
              ...x,
              servings: Math.max(0.25, Math.round((x.servings + d) * 4) / 4),
            }
          : x,
      ),
    )
  const drop = (k: number) => setItems((xs) => xs!.filter((_, j) => j !== k))

  return (
    <>
      <form
        className={st.bar}
        onSubmit={(e) => {
          e.preventDefault()
          run()
        }}
      >
        <div className={st.field}>
          <input ref={textRef} value={text} onChange={(e) => setText(e.target.value)} aria-label="What did you eat" enterKeyHint="go" />
          <AnimatePresence mode="wait">
            {!text && (
              <motion.span
                key={hint}
                className={st.ph}
                initial={{ opacity: 0, y: -8, filter: 'blur(4px)' }}
                animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
                exit={{ opacity: 0, y: 8, filter: 'blur(4px)' }}
                transition={{ type: 'spring', stiffness: 260, damping: 24 }}
              >
                {listening ? 'Listening…' : `“${EXAMPLES[hint]}”`}
              </motion.span>
            )}
          </AnimatePresence>
        </div>
        <motion.button type="button" className={st.mic} onClick={() => (ai ? camRef.current?.click() : setConnect(true))} whileTap={{ scale: 0.9 }} aria-label="Photo of your food">
          <Camera size={18} />
        </motion.button>
        <input ref={camRef} type="file" accept="image/*" capture="environment" hidden onChange={(e) => (onPhoto(e.target.files?.[0]), (e.target.value = ''))} />
        <motion.button type="button" className={st.mic} onClick={listen} whileTap={{ scale: 0.9 }} aria-label="Say what you ate">
          <Mic size={18} />
        </motion.button>
        <motion.button type="submit" className={st.go} whileTap={{ scale: 0.9 }} disabled={!text.trim()} aria-label="Log it">
          <ArrowUp size={18} strokeWidth={2.4} />
        </motion.button>
      </form>
      {(micErr || aiErr) && !listening && !busy && (
        <p className={st.micErr} role="alert">
          {micErr || aiErr}
        </p>
      )}
      <AnimatePresence>
        {busy && (
          <motion.div className={st.thinking} initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
            <span className={st.dots}>
              <i />
              <i />
              <i />
            </span>
            {busy === 'photo' ? 'Looking at your photo' : 'Working out what you had'}
          </motion.div>
        )}
      </AnimatePresence>
      <AiConnect open={connect} onClose={() => setConnect(false)} />

      {createPortal(
        <AnimatePresence>
          {listening && (
            <motion.div className={st.voice} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
              <motion.div
                className={st.voiceCard}
                initial={{ y: 40, scale: 0.96, filter: 'blur(8px)' }}
                animate={{ y: 0, scale: 1, filter: 'blur(0px)' }}
                exit={{ y: 30, opacity: 0 }}
                transition={{ type: 'spring', stiffness: 260, damping: 26 }}
              >
                <div className={st.orb} data-live={heard ? 'talk' : 'wait'}>
                  <span />
                  <span />
                  <span />
                  <Mic size={26} />
                </div>
                <div className={st.voiceTitle}>{heard ? 'Got it so far' : 'Listening'}</div>
                <p className={st.heard} aria-live="polite">
                  {heard || 'Say what you ate and drank, like “two eggs, toast and a coffee”'}
                </p>
                <div className={st.voiceBtns}>
                  <button type="button" className={st.cancel} onClick={() => stopListening(false)}>
                    Cancel
                  </button>
                  <button type="button" className={st.done} onClick={() => stopListening(true)}>
                    Done
                  </button>
                </div>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>,
        document.body,
      )}

      <Sheet open={!!items} onClose={() => setItems(null)} title="Here’s what we got">
        <div className={st.meals}>
          {MEALS.map((m) => (
            <button key={m.id} type="button" className={cx(st.meal, meal === m.id && st.mealOn)} onClick={() => setMeal(m.id)}>
              <span>{m.label}</span>
            </button>
          ))}
        </div>
        <div className={st.list}>
          <AnimatePresence initial={false}>
            {items?.map((it, k) =>
              it.food ? (
                <motion.div
                  key={it.text + k}
                  layout
                  className={st.row}
                  initial={{ opacity: 0, y: -12, filter: 'blur(6px)' }}
                  animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
                  exit={{ opacity: 0, x: -40 }}
                  transition={{
                    type: 'spring',
                    stiffness: 260,
                    damping: 24,
                    delay: k * 0.05,
                  }}
                >
                  <div className={st.rowMain}>
                    <div className={st.name}>{it.food.name}</div>
                    <div className={st.sub}>
                      {it.servings} × {it.food.serving} · {fmtNumber(Math.round(it.food.kcal * it.servings))} kcal
                    </div>
                    {it.ask && (
                      <div className={cx(st.ask, st.askWrap)}>
                        <span>{it.ask.q}</span>
                        {it.ask.options.map((o) => (
                          <button key={o.label} type="button" className={cx(st.askChip, st.askWide, it.chose === o.label && st.askOn)} onClick={() => pickOption(k, o)}>
                            {o.label}
                          </button>
                        ))}
                      </div>
                    )}
                    {!it.ask && (it.guessed || it.picked) && (
                      <div className={st.ask}>
                        <span>{it.guessed ? 'How many?' : 'Amount'}</span>
                        {[1, 2, 3, 4].map((n) => (
                          <button key={n} type="button" className={cx(st.askChip, it.picked === n && st.askOn)} onClick={() => setCount(k, n)}>
                            {n}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                  <div className={st.step}>
                    <button type="button" onClick={() => bump(k, -0.25)} aria-label="Less">
                      <Minus size={14} />
                    </button>
                    <button type="button" onClick={() => bump(k, 0.25)} aria-label="More">
                      <Plus size={14} />
                    </button>
                  </div>
                  <button type="button" className={st.x} onClick={() => drop(k)} aria-label="Remove">
                    <X size={16} />
                  </button>
                </motion.div>
              ) : null,
            )}
          </AnimatePresence>
          {water > 0 && (
            <div className={st.row}>
              <span className={st.waterIcon}>
                <Droplet size={16} />
              </span>
              <div className={st.rowMain}>
                <div className={st.name}>Water</div>
                <div className={st.sub}>{water} ml</div>
              </div>
              <button type="button" className={st.x} onClick={() => setWater(0)} aria-label="Remove water">
                <X size={16} />
              </button>
            </div>
          )}
          {missing.map((m) => (
            <div key={m.text} className={cx(st.row, st.miss)}>
              <div className={st.rowMain}>
                <div className={st.name}>{m.note}</div>
                <div className={st.sub}>Not in our list yet</div>
              </div>
              <button
                type="button"
                className={st.find}
                onClick={() => {
                  setItems(null)
                  onSearch(m.note ?? m.text)
                }}
              >
                <Search size={14} /> Find
              </button>
            </div>
          ))}
          {items && !found.length && !water && !missing.length && <p className={st.sub}>Nothing to log. Try something like “2 eggs and a coffee”.</p>}
        </div>
        {note && <p className={st.aiNote}>{note}</p>}
        {ai && (
          <form
            className={st.fix}
            onSubmit={(e) => {
              e.preventDefault()
              refine()
            }}
          >
            <Sparkles size={15} />
            <input value={fix} onChange={(e) => setFix(e.target.value)} placeholder="Fix something, like “it was a large portion”" enterKeyHint="send" aria-label="Fix something" />
            {fix.trim() && <button type="submit">Update</button>}
          </form>
        )}
        {!ai && (
          <button type="button" className={st.aiPrompt} onClick={() => setConnect(true)}>
            <Sparkles size={15} /> Connect an AI for photos and better guesses
          </button>
        )}
        <Button block disabled={!found.length && !water} onClick={save}>
          {found.length ? `Add ${found.length} item${found.length === 1 ? '' : 's'} · ${fmtNumber(Math.round(kcal))} kcal` : water ? `Add ${water} ml water` : 'Add'}
        </Button>
      </Sheet>
    </>
  )
}
