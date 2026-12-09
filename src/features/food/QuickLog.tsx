import { useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { ArrowUp, Droplet, Mic, Minus, Plus, Search, X } from 'lucide-react'
import { db, uid } from '../../db/db'
import type { MealType } from '../../db/types'
import { mealForNow, parseQuickLog, type Parsed } from '../../lib/quicklog'
import { fmtNumber } from '../../lib/stats'
import { Button, Sheet, cx } from '../../components/ui'
import { MEALS } from './AddFoodSheet'
import st from './QuickLog.module.css'

type SR = { start: () => void; stop: () => void; onresult: (e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void; onend: () => void; interimResults: boolean; lang: string }
const Speech = (window as unknown as { SpeechRecognition?: new () => SR; webkitSpeechRecognition?: new () => SR }).SpeechRecognition ??
  (window as unknown as { webkitSpeechRecognition?: new () => SR }).webkitSpeechRecognition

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

  const run = (t = text) => {
    if (!t.trim()) return
    const r = parseQuickLog(t)
    setItems(r.items)
    setWater(r.waterMl)
    setMeal(r.meal ?? mealForNow())
  }

  const listen = () => {
    if (!Speech) return
    if (listening) {
      rec.current?.stop()
      return
    }
    const r = new Speech()
    r.lang = navigator.language || 'en-US'
    r.interimResults = true
    let said = ''
    r.onresult = (e) => {
      said = Array.from(e.results).map((x) => x[0].transcript).join(' ')
      setText(said)
    }
    r.onend = () => {
      setListening(false)
      if (said) run(said)
    }
    rec.current = r
    setListening(true)
    r.start()
  }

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

  const bump = (k: number, d: number) => setItems((xs) => xs!.map((x, j) => (j === k ? { ...x, servings: Math.max(0.25, Math.round((x.servings + d) * 4) / 4) } : x)))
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
          <input value={text} onChange={(e) => setText(e.target.value)} aria-label="What did you eat" enterKeyHint="go" />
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
        {Speech && (
          <motion.button type="button" className={cx(st.mic, listening && st.micOn)} onClick={listen} whileTap={{ scale: 0.9 }} aria-label={listening ? 'Stop listening' : 'Say what you ate'}>
            <Mic size={18} />
          </motion.button>
        )}
        <motion.button type="submit" className={st.go} whileTap={{ scale: 0.9 }} disabled={!text.trim()} aria-label="Log it">
          <ArrowUp size={18} strokeWidth={2.4} />
        </motion.button>
      </form>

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
                <motion.div key={it.text + k} layout className={st.row} initial={{ opacity: 0, y: -12, filter: 'blur(6px)' }} animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }} exit={{ opacity: 0, x: -40 }} transition={{ type: 'spring', stiffness: 260, damping: 24, delay: k * 0.05 }}>
                  <div className={st.rowMain}>
                    <div className={st.name}>{it.food.name}</div>
                    <div className={st.sub}>
                      {it.servings} × {it.food.serving} · {fmtNumber(Math.round(it.food.kcal * it.servings))} kcal
                    </div>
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
        <Button block disabled={!found.length && !water} onClick={save}>
          {found.length ? `Add ${found.length} item${found.length === 1 ? '' : 's'} · ${fmtNumber(Math.round(kcal))} kcal` : water ? `Add ${water} ml water` : 'Add'}
        </Button>
      </Sheet>
    </>
  )
}
