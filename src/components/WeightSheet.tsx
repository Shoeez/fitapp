import { useEffect, useState } from 'react'
import { db, uid } from '../db/db'
import { dayKey } from '../lib/date'
import { Button, Sheet, ui } from './ui'

export default function WeightSheet({ open, onClose, last }: { open: boolean; onClose: () => void; last?: number }) {
  const [val, setVal] = useState('')
  useEffect(() => {
    if (open) setVal(last ? String(last) : '')
  }, [open, last])
  const n = Number(val)
  const ok = val !== '' && n > 40 && n < 800
  const save = async () => {
    if (!ok) return
    const date = dayKey()
    // one entry per day, the latest wins
    const existing = await db.weights.where('date').equals(date).first()
    await db.weights.put({ id: existing?.id ?? uid(), date, lbs: Math.round(n * 10) / 10, at: Date.now() })
    onClose()
  }
  return (
    <Sheet open={open} onClose={onClose} title="Log body weight">
      <form
        onSubmit={(e) => {
          e.preventDefault()
          save()
        }}
      >
        <label className={ui.field}>
          <span className={ui.fieldLabel}>Weight (lbs)</span>
          <input
            className={ui.input}
            inputMode="decimal"
            enterKeyHint="done"
            placeholder="e.g. 172.4"
            value={val}
            onChange={(e) => setVal(e.target.value.replace(',', '.').replace(/[^\d.]/g, ''))}
            autoFocus
          />
        </label>
        <p className={`${ui.small} ${ui.faint}`} style={{ marginBottom: 20 }}>
          Weigh yourself at the same time of day for the most useful trend. Daily numbers swing by a few pounds, so look at the weekly direction.
        </p>
        <Button type="submit" block disabled={!ok}>
          Save
        </Button>
      </form>
    </Sheet>
  )
}
