import { useEffect, useState } from 'react'
import { db, uid } from '../db/db'
import type { MeasureKey, Measurement } from '../db/types'
import { dayKey } from '../lib/date'
import { MEASURES } from '../lib/body'
import { Button, Sheet, ui } from './ui'

export default function MeasureSheet({ open, onClose, last }: { open: boolean; onClose: () => void; last: Partial<Record<MeasureKey, number>> }) {
  const [vals, setVals] = useState<Record<string, string>>({})
  useEffect(() => {
    if (open) setVals(Object.fromEntries(MEASURES.map((m) => [m.id, last[m.id] ? String(last[m.id]) : ''])))
  }, [open, last])
  const parsed = Object.fromEntries(
    MEASURES.map((m) => [m.id, Number(vals[m.id])]).filter(([, n]) => (n as number) > 15 && (n as number) < 250),
  ) as Partial<Record<MeasureKey, number>>
  const ok = Object.keys(parsed).length > 0
  const save = async () => {
    if (!ok) return
    const date = dayKey()
    const existing = await db.measures.where('date').equals(date).first()
    const rounded = Object.fromEntries(Object.entries(parsed).map(([k, n]) => [k, Math.round(n! * 10) / 10]))
    const row: Measurement = { ...existing, ...rounded, id: existing?.id ?? uid(), date, at: Date.now() }
    await db.measures.put(row)
    onClose()
  }
  return (
    <Sheet open={open} onClose={onClose} title="Measurements">
      <form
        onSubmit={(e) => {
          e.preventDefault()
          save()
        }}
      >
        {MEASURES.map((m) => (
          <label key={m.id} className={ui.field}>
            <span className={ui.fieldLabel}>
              {m.label} (cm)
            </span>
            <input
              className={ui.input}
              inputMode="decimal"
              enterKeyHint="next"
              placeholder={m.hint}
              value={vals[m.id] ?? ''}
              onChange={(e) => setVals((v) => ({ ...v, [m.id]: e.target.value.replace(',', '.').replace(/[^\d.]/g, '') }))}
            />
          </label>
        ))}
        <p className={`${ui.small} ${ui.faint}`} style={{ marginBottom: 20 }}>
          Measure in the morning with a soft tape, snug but not pressing. Waist and neck give you a body fat estimate, women add hips.
        </p>
        <Button type="submit" block disabled={!ok}>
          Save
        </Button>
      </form>
    </Sheet>
  )
}
