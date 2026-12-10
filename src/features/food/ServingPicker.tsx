import { useEffect, useState } from 'react'
import { Stepper, cx } from '../../components/ui'
import st from './Food.module.css'

const QUICK = [0.5, 0.75, 1, 1.5, 2, 3]
const label = (v: number) => ({ 0.5: '½', 0.75: '¾', 1.5: '1½' } as Record<number, string>)[v] ?? String(v)
const fmt = (v: number) => (v % 1 ? v.toFixed(2).replace(/0$/, '') : v)

// servings with quick picks, and grams or ml when the serving says how much it is
export default function ServingPicker({ serving, value, onChange }: { serving: string; value: number; onChange: (n: number) => void }) {
  const m = serving.match(/(\d+(?:\.\d+)?)\s*(g|ml)\b/i)
  const base = m ? Number(m[1]) : 0
  const unit = m ? m[2].toLowerCase() : ''
  const [amt, setAmt] = useState('')
  useEffect(() => {
    if (base) setAmt(String(Math.round(base * value)))
  }, [base, value])
  return (
    <div className={st.serving}>
      <div className={st.servingsRow}>
        <span>Servings of {serving}</span>
        <Stepper value={value} min={0.25} max={20} step={0.25} onChange={onChange} format={fmt} />
      </div>
      <div className={st.quickRow}>
        {QUICK.map((q) => (
          <button key={q} type="button" className={cx(st.quickChip, value === q && st.quickOn)} onClick={() => onChange(q)}>
            {label(q)}
          </button>
        ))}
      </div>
      {base > 0 && (
        <label className={st.amtRow}>
          <span>Or the exact amount</span>
          <span className={st.amtBox}>
            <input
              inputMode="decimal"
              value={amt}
              onChange={(e) => {
                const v = e.target.value.replace(/[^\d.]/g, '')
                setAmt(v)
                const n = Number(v)
                if (n > 0) onChange(Math.round((n / base) * 100) / 100)
              }}
              aria-label={`Amount in ${unit}`}
            />
            {unit}
          </span>
        </label>
      )}
    </div>
  )
}
