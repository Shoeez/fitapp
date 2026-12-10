import { motion } from 'motion/react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Camera, Check, Star, ChevronLeft, Globe, MessageSquareText, Plus, ScanBarcode, Search, X } from 'lucide-react'
import { FOODS, type Food } from '../../data/foods'
import type { MealType } from '../../db/types'
import { Button, Chips, IconButton, Sheet, cx, ui } from '../../components/ui'
import { addFood, recentFoods } from '../../lib/profile'
import { searchOpenFoodFacts } from '../../lib/off'
import { lookupBarcode } from '../../lib/barcode'
import Scanner from '../../components/Scanner'
import ServingPicker from './ServingPicker'
import { isFav, loadFavs, toggleFav } from '../../lib/favs'
import { loadMeals, logMeal, mealKcal, removeMeal, type SavedMeal } from '../../lib/meals'
import listSt from '../../components/ExerciseList.module.css'
import st from './Food.module.css'

export const MEALS: { id: MealType; label: string }[] = [
  { id: 'breakfast', label: 'Breakfast' },
  { id: 'lunch', label: 'Lunch' },
  { id: 'dinner', label: 'Dinner' },
  { id: 'snack', label: 'Snacks' },
]

const mealForNow = (): MealType => {
  const h = new Date().getHours()
  return h < 11 ? 'breakfast' : h < 16 ? 'lunch' : h < 21 ? 'dinner' : 'snack'
}

type Mode = 'search' | 'recent' | 'meals' | 'custom'

export default function AddFoodSheet({ open, onClose, date, meal: initialMeal, query = '', scan: scanFirst = false }: { open: boolean; onClose: () => void; date: string; meal?: MealType; query?: string; scan?: boolean }) {
  const [meal, setMeal] = useState<MealType>(initialMeal ?? mealForNow())
  const [mode, setMode] = useState<Mode>('search')
  const [q, setQ] = useState('')
  const [picked, setPicked] = useState<Food | null>(null)
  const [servings, setServings] = useState(1)
  const [recent, setRecent] = useState<Food[]>([])
  const [online, setOnline] = useState<Food[] | null>(null)
  const [onlineState, setOnlineState] = useState<'idle' | 'loading' | 'error'>('idle')
  const [custom, setCustom] = useState({ name: '', kcal: '', protein: '', carbs: '', fat: '' })
  const abort = useRef<AbortController | null>(null)
  const [scan, setScan] = useState(false)
  const [meals, setMeals] = useState<SavedMeal[]>([])
  const [scanMsg, setScanMsg] = useState('')
  const [notFound, setNotFound] = useState(false)
  const [added, setAdded] = useState<Record<string, boolean>>({})
  const [favs, setFavs] = useState<Food[]>([])

  useEffect(() => {
    if (!open) return
    setMeal(initialMeal ?? mealForNow())
    setMode('search')
    setQ(query)
    setPicked(null)
    setOnline(null)
    setOnlineState('idle')
    setCustom({ name: '', kcal: '', protein: '', carbs: '', fat: '' })
    setScanMsg('')
    setScan(scanFirst)
    setAdded({})
    loadMeals().then(setMeals)
    loadFavs().then((f) => {
      setFavs(f)
      if (f.length && !query) setMode('recent')
    })
    recentFoods().then((r) => {
      setRecent(r.map((f) => ({ name: f.name, serving: f.serving, kcal: f.kcal, protein: f.protein, carbs: f.carbs, fat: f.fat, group: 'Recent' })))
      // recent first, like most food apps, unless a search was passed in
      if (r.length && !query) setMode('recent')
    })
  }, [open, initialMeal, query, scanFirst])

  const local = useMemo(() => {
    const n = q.trim().toLowerCase()
    if (!n) return FOODS.slice(0, 40)
    const words = n.split(/\s+/)
    return FOODS.filter((f) => words.every((w) => f.name.toLowerCase().includes(w) || f.group.toLowerCase().includes(w)))
  }, [q])

  const searchOnline = async () => {
    abort.current?.abort()
    const c = new AbortController()
    abort.current = c
    setOnlineState('loading')
    try {
      const t = setTimeout(() => c.abort(), 12000)
      setOnline(await searchOpenFoodFacts(q.trim(), c.signal))
      clearTimeout(t)
      setOnlineState('idle')
    } catch {
      setOnlineState('error')
    }
  }

  const onCode = useCallback(async (code: string) => {
    setScan(false)
    setNotFound(false)
    setScanMsg('Looking up ' + code + '…')
    try {
      const f = await lookupBarcode(code, AbortSignal.timeout(12000))
      if (f) {
        setScanMsg('')
        setPicked(f)
        setServings(1)
      } else {
        setScanMsg(`No nutrition info for ${code} yet. Snap the nutrition label and the AI will read it, or type it in below.`)
        setNotFound(true)
        setMode('custom')
      }
    } catch {
      setScanMsg('Couldn’t reach the food database. Check your connection.')
    }
  }, [])

  const pick = (f: Food) => {
    setPicked(f)
    setServings(1)
  }

  const save = async (f: Food, n: number) => {
    await addFood({ date, meal, name: f.name, serving: f.serving, servings: n, kcal: f.kcal, protein: f.protein, carbs: f.carbs, fat: f.fat })
    onClose()
  }

  // one tap logs a single serving and the sheet stays open for more
  const quick = async (f: Food, k: string) => {
    if (added[k]) return
    setAdded((a) => ({ ...a, [k]: true }))
    await addFood({ date, meal, name: f.name, serving: f.serving, servings: 1, kcal: f.kcal, protein: f.protein, carbs: f.carbs, fat: f.fat })
  }

  const rows = (list: Food[]) => (
    <div className={st.foodList}>
      {list.map((f, i) => {
        const k = `${f.name}-${i}`
        return (
          <div key={k} className={st.rowWrap}>
            <button type="button" className={st.foodRow} onClick={() => pick(f)}>
              <div style={{ minWidth: 0, flex: 1 }}>
                <div className={ui.rowTitle}>{f.name}</div>
                <div className={ui.rowSub}>
                  {f.serving} · P {Math.round(f.protein)} · C {Math.round(f.carbs)} · F {Math.round(f.fat)}
                </div>
              </div>
              <div className={cx(st.foodKcal, 'num')}>{f.kcal}</div>
            </button>
            <button type="button" className={st.plusOne} data-done={added[k] || undefined} aria-label={`Add ${f.name}`} onClick={() => quick(f, k)}>
              {added[k] ? <Check size={17} strokeWidth={3} /> : <Plus size={18} />}
            </button>
          </div>
        )
      })}
    </div>
  )
  const nAdded = Object.keys(added).length
  const mealName = MEALS.find((m) => m.id === meal)?.label.toLowerCase()

  const n = (v: string) => Math.max(0, Number(v) || 0)

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={picked ? '' : 'Add food'}
      action={
        picked ? (
          <IconButton aria-label="Back to search" onClick={() => setPicked(null)} style={{ width: 36, height: 36 }}>
            <ChevronLeft size={18} />
          </IconButton>
        ) : undefined
      }
    >
      {picked ? (
        <div>
          <div className={st.pickedHead}>
            <h2 className={st.pickedName}>{picked.name}</h2>
            <motion.button type="button" className={st.star} data-on={isFav(favs, picked) || undefined} aria-label={isFav(favs, picked) ? 'Remove from favorites' : 'Add to favorites'} whileTap={{ scale: 0.8 }} onClick={async () => setFavs(await toggleFav(picked))}>
              <Star size={20} fill={isFav(favs, picked) ? 'currentColor' : 'none'} />
            </motion.button>
          </div>
          <p className={ui.muted}>{picked.serving} per serving</p>
          <div className={st.pickedKcal}>
            <span className="num">{Math.round(picked.kcal * servings)}</span>
            <small>kcal</small>
          </div>
          <div className={st.macroRow}>
            <div>
              <span style={{ background: 'var(--protein)' }} />
              Protein <b className="num">{Math.round(picked.protein * servings)}g</b>
            </div>
            <div>
              <span style={{ background: 'var(--carbs)' }} />
              Carbs <b className="num">{Math.round(picked.carbs * servings)}g</b>
            </div>
            <div>
              <span style={{ background: 'var(--fatc)' }} />
              Fat <b className="num">{Math.round(picked.fat * servings)}g</b>
            </div>
          </div>
          <ServingPicker serving={picked.serving} value={servings} onChange={setServings} />
          <div style={{ margin: '18px 0' }}>
            <Chips items={MEALS} value={meal} onChange={setMeal} />
          </div>
          <Button variant="accent" block onClick={() => save(picked, servings)}>
            Add to {MEALS.find((m) => m.id === meal)?.label.toLowerCase()}
          </Button>
        </div>
      ) : (
        <>
          <div style={{ marginBottom: 12 }}>
            <Chips items={MEALS} value={meal} onChange={setMeal} />
          </div>
          <div className={st.ways}>
            <button type="button" className={cx(st.way, st.wayMain)} onClick={() => setScan(true)}>
              <ScanBarcode size={24} />
              Scan barcode
            </button>
            <button type="button" className={st.way} onClick={() => { window.dispatchEvent(new CustomEvent('food-photo', { detail: meal })); onClose() }}>
              <Camera size={24} />
              Snap a photo
            </button>
            <button type="button" className={st.way} onClick={() => { onClose(); setTimeout(() => window.dispatchEvent(new CustomEvent('food-describe', { detail: meal })), 320) }}>
              <MessageSquareText size={24} />
              Describe it
            </button>
          </div>
          {nAdded > 0 && (
            <button type="button" className={st.addedBar} onClick={onClose}>
              <Check size={16} strokeWidth={3} /> {nAdded} added to {mealName} · Done
            </button>
          )}
          <div style={{ marginBottom: 12 }}>
            <Chips
              items={[
                { id: 'search', label: 'Search' },
                { id: 'recent', label: 'Recent' },
                { id: 'meals', label: 'Meals' },
                { id: 'custom', label: 'Quick add' },
              ]}
              value={mode}
              onChange={(m) => setMode(m as Mode)}
            />
          </div>
          {mode === 'search' && (
            <>
              <form
                onSubmit={(e) => {
                  e.preventDefault()
                  ;(document.activeElement as HTMLElement)?.blur()
                }}
              >
                <div className={st.searchRow}>
                  <label className={listSt.search}>
                    <Search size={18} />
                    <input type="search" placeholder="Eggs, rice, pizza…" value={q} onChange={(e) => setQ(e.target.value)} enterKeyHint="search" autoCorrect="off" />
                  </label>
                  <button type="button" className={st.scanBtn} aria-label="Scan a barcode" onClick={() => setScan(true)}>
                    <ScanBarcode size={20} />
                  </button>
                </div>
              </form>
              {scanMsg && <p className={st.scanMsg}>{scanMsg}</p>}
              {rows(local)}
              {q.trim().length > 1 && (
                <div style={{ marginTop: 16 }}>
                  {online === null ? (
                    <Button variant="secondary" block onClick={searchOnline} disabled={onlineState === 'loading'}>
                      <Globe size={17} /> {onlineState === 'loading' ? 'Searching…' : `Search packaged foods for “${q.trim()}”`}
                    </Button>
                  ) : online.length ? (
                    <>
                      <div className={st.groupLabel}>Packaged foods · Open Food Facts</div>
                      {rows(online)}
                    </>
                  ) : (
                    <p className={ui.muted} style={{ textAlign: 'center' }}>
                      No packaged foods found.
                    </p>
                  )}
                  {onlineState === 'error' && (
                    <p className={ui.muted} style={{ textAlign: 'center', marginTop: 8 }}>
                      Couldn’t reach the food database. Check your connection or use Quick add.
                    </p>
                  )}
                </div>
              )}
            </>
          )}
          {mode === 'meals' &&
            (meals.length ? (
              <div className={st.foodList}>
                {meals.map((m) => (
                  <div key={m.id} className={st.foodRow}>
                    <button type="button" style={{ minWidth: 0, flex: 1, textAlign: 'left', background: 'none', color: 'inherit' }} onClick={async () => { await logMeal(m, date, meal); onClose() }}>
                      <div className={ui.rowTitle}>{m.name}</div>
                      <div className={ui.rowSub}>{m.items.map((x) => x.name).join(', ')}</div>
                    </button>
                    <div className={cx(st.foodKcal, 'num')}>{mealKcal(m)}</div>
                    <button type="button" className={st.saveMeal} aria-label={`Delete ${m.name}`} onClick={async () => { await removeMeal(m.id); setMeals(await loadMeals()) }}>
                      <X size={14} />
                    </button>
                  </div>
                ))}
              </div>
            ) : (
              <p className={ui.muted} style={{ textAlign: 'center', padding: 24 }}>Meals you eat often can be saved with the bookmark next to a meal on the Food page, then added here in one tap.</p>
            ))}
          {mode === 'recent' && (
            <>
              {favs.length > 0 && (
                <>
                  <div className={st.groupLabel} style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                    <Star size={12} fill="#ffc53d" color="#ffc53d" /> Favorites
                  </div>
                  {rows(favs)}
                  <div className={st.groupLabel} style={{ marginTop: 14 }}>
                    Recent
                  </div>
                </>
              )}
              {recent.length ? rows(recent.filter((r) => !isFav(favs, r))) : <p className={ui.muted} style={{ textAlign: 'center', padding: 24 }}>Foods you log show up here for one-tap re-logging. Tap the star on any food to keep it at the top.</p>}
            </>
          )}
          {mode === 'custom' && notFound && (
            <button type="button" className={cx(st.way, st.wayMain)} style={{ width: '100%', flexDirection: 'row', justifyContent: 'center', marginBottom: 14 }} onClick={() => { window.dispatchEvent(new CustomEvent('food-photo', { detail: meal })); onClose() }}>
              <Camera size={20} /> Snap the nutrition label
            </button>
          )}
          {mode === 'custom' && (
            <form
              onSubmit={(e) => {
                e.preventDefault()
                if (!custom.name.trim() || !custom.kcal) return
                save({ name: custom.name.trim(), serving: '1 serving', kcal: n(custom.kcal), protein: n(custom.protein), carbs: n(custom.carbs), fat: n(custom.fat), group: 'Custom' }, 1)
              }}
            >
              <label className={ui.field}>
                <span className={ui.fieldLabel}>Name</span>
                <input className={ui.input} value={custom.name} onChange={(e) => setCustom({ ...custom, name: e.target.value })} placeholder="e.g. Mom’s chicken pasta" />
              </label>
              <div className={st.customGrid}>
                {(['kcal', 'protein', 'carbs', 'fat'] as const).map((k) => (
                  <label key={k} className={ui.field}>
                    <span className={ui.fieldLabel}>{k === 'kcal' ? 'Calories' : `${k[0].toUpperCase()}${k.slice(1)} (g)`}</span>
                    <input className={ui.input} inputMode="decimal" value={custom[k]} onChange={(e) => setCustom({ ...custom, [k]: e.target.value.replace(/[^\d.]/g, '') })} placeholder="0" />
                  </label>
                ))}
              </div>
              <Button type="submit" variant="accent" block disabled={!custom.name.trim() || !custom.kcal}>
                Add to {mealName}
              </Button>
            </form>
          )}
        </>
      )}
      {scan && <Scanner onCode={onCode} onClose={() => setScan(false)} />}
    </Sheet>
  )
}
