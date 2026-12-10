import { useEffect, useState } from 'react'
import { ScanBarcode } from 'lucide-react'
import { db } from '../../db/db'
import { Button, Sheet } from '../../components/ui'
import Scanner from '../../components/Scanner'
import { lookupVolume } from '../../lib/barcode'
import { parseQuickLog } from '../../lib/quicklog'
import { chime, haptic } from '../../lib/reward'
import st from './Water.module.css'

const SIZES = [
  { label: 'Sip', ml: 100, h: 0.25 },
  { label: 'Cup', ml: 200, h: 0.42 },
  { label: 'Glass', ml: 250, h: 0.5 },
  { label: 'Can', ml: 330, h: 0.6 },
  { label: 'Bottle', ml: 500, h: 0.75 },
  { label: 'Big bottle', ml: 750, h: 0.88 },
  { label: '1 litre', ml: 1000, h: 1 },
]

// pick a size, type any amount, describe it, or scan the bottle
export default function WaterSheet({ open, onClose, date, current }: { open: boolean; onClose: () => void; date: string; current: number }) {
  const [text, setText] = useState('')
  const [scan, setScan] = useState(false)
  const [msg, setMsg] = useState('')
  const [unitOz] = useState(() => navigator.language === 'en-US')
  useEffect(() => {
    if (open) {
      setText('')
      setMsg('')
    }
  }, [open])

  const add = async (ml: number) => {
    if (!ml) return
    haptic()
    chime('set')
    const cur = await db.water.get(date)
    await db.water.put({ date, ml: Math.max(0, (cur?.ml ?? 0) + ml) })
    localStorage.setItem('lastWater', String(ml))
    onClose()
  }

  // plain numbers count as ml, or oz when that is the local unit
  const fromText = (t: string) => {
    const s = t.trim().toLowerCase()
    if (!s) return 0
    if (/^\d+(\.\d+)?$/.test(s)) return Math.round(Number(s) * (unitOz ? 29.57 : 1))
    const oz = s.match(/(\d+(?:\.\d+)?)\s*(?:fl\.?\s*)?oz|ounces?/)
    if (oz && oz[1]) return Math.round(Number(oz[1]) * 29.57)
    return parseQuickLog(/water/.test(s) ? s : `${s} water`).waterMl
  }
  const guess = fromText(text)
  const last = Number(localStorage.getItem('lastWater')) || 0
  const fmt = (ml: number) => (unitOz ? `${Math.round(ml / 29.57)} oz` : ml >= 1000 ? `${ml / 1000} L` : `${ml} ml`)

  return (
    <Sheet open={open} onClose={onClose} title="Add water">
      <div className={st.sizes}>
        {SIZES.map((x) => (
          <button key={x.ml} type="button" className={st.size} onClick={() => add(x.ml)}>
            <span className={st.cup}>
              <i style={{ height: `${x.h * 100}%` }} />
            </span>
            <b>{x.label}</b>
            <small>{fmt(x.ml)}</small>
          </button>
        ))}
        <button type="button" className={st.size} onClick={() => setScan(true)}>
          <span className={st.scanIcon}>
            <ScanBarcode size={22} />
          </span>
          <b>Scan bottle</b>
          <small>reads the size</small>
        </button>
      </div>
      <form
        className={st.form}
        onSubmit={(e) => {
          e.preventDefault()
          if (guess) add(guess)
          else setMsg(unitOz ? 'Try a number like 16, or “a big bottle”' : 'Try a number like 400, or “a big bottle”')
        }}
      >
        <input value={text} onChange={(e) => setText(e.target.value)} placeholder={unitOz ? 'Any amount, like 16 or “2 glasses”' : 'Any amount, like 400 or “2 glasses”'} inputMode="text" enterKeyHint="done" />
        <Button type="submit" variant="accent" disabled={!text.trim()}>
          {guess ? `Add ${fmt(guess)}` : 'Add'}
        </Button>
      </form>
      {msg && <p className={st.msg}>{msg}</p>}
      <div className={st.row}>
        {last > 0 && (
          <button type="button" className={st.link} onClick={() => add(last)}>
            Same as last time, {fmt(last)}
          </button>
        )}
        {current > 0 && (
          <button type="button" className={st.link} onClick={() => add(-Math.min(current, last || 250))}>
            Undo {fmt(Math.min(current, last || 250))}
          </button>
        )}
      </div>
      {scan && (
        <Scanner
          onClose={() => setScan(false)}
          onCode={async (code) => {
            setScan(false)
            setMsg('Looking up the bottle…')
            const r = await lookupVolume(code, AbortSignal.timeout(10000)).catch(() => null)
            if (r?.ml) {
              setText(String(unitOz ? Math.round(r.ml / 29.57) : r.ml))
              setMsg(`${r.name}, ${fmt(r.ml)}. Tap Add, or change it if you drank less.`)
            } else setMsg('Couldn’t find that bottle’s size. Type the amount instead.')
          }}
        />
      )}
    </Sheet>
  )
}
