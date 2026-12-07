import { useMemo, useState } from 'react'
import { Check, ChevronRight, Search } from 'lucide-react'
import { CATEGORIES, EXERCISES, imageUrl, muscleLabel } from '../db/exercises'
import type { Category, Exercise } from '../db/types'
import { Chips, ui, cx } from './ui'
import st from './ExerciseList.module.css'

type Filter = Category | 'all'
const FILTERS: { id: Filter; label: string }[] = [{ id: 'all', label: 'All' }, ...CATEGORIES]

export function useExerciseFilter(initial: Filter = 'all') {
  const [q, setQ] = useState('')
  const [cat, setCat] = useState<Filter>(initial)
  const list = useMemo(() => {
    const needle = q.trim().toLowerCase()
    return EXERCISES.filter(
      (e) =>
        (cat === 'all' || e.category === cat) &&
        (!needle ||
          e.name.toLowerCase().includes(needle) ||
          e.primary.some((m) => m.includes(needle)) ||
          e.equipment.toLowerCase().includes(needle)),
    )
  }, [q, cat])
  return { q, setQ, cat, setCat, list }
}

export function ExerciseFilters({ q, setQ, cat, setCat }: ReturnType<typeof useExerciseFilter>) {
  return (
    <div className={st.filters}>
      <label className={st.search}>
        <Search size={18} />
        <input
          type="search"
          placeholder="Search exercises or muscles"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          enterKeyHint="search"
          autoCorrect="off"
          autoCapitalize="off"
        />
      </label>
      <Chips items={FILTERS} value={cat} onChange={setCat} />
    </div>
  )
}

export function ExerciseRows({
  list,
  onPick,
  selected,
}: {
  list: Exercise[]
  onPick: (e: Exercise) => void
  selected?: Set<string>
}) {
  if (!list.length) return <div className={ui.empty}>No exercises match that search.</div>
  return (
    <div className={ui.list}>
      {list.map((e) => {
        const on = selected?.has(e.id)
        return (
          <button key={e.id} type="button" className={ui.row} onClick={() => onPick(e)}>
            <img className={ui.thumb} src={imageUrl(e.images[0])} alt="" loading="lazy" decoding="async" />
            <div className={ui.rowMain}>
              <div className={ui.rowTitle}>{e.name}</div>
              <div className={ui.rowSub}>
                {e.primary.map(muscleLabel).join(', ')} · {e.equipment}
              </div>
            </div>
            <div className={ui.rowEnd}>
              {selected ? (
                <span className={cx(st.check, on && st.checkOn)}>{on && <Check size={14} strokeWidth={3} />}</span>
              ) : (
                <ChevronRight size={18} />
              )}
            </div>
          </button>
        )
      })}
    </div>
  )
}
