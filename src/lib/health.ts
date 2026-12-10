import { db, uid } from '../db/db'
import { dayKey } from './date'
import { saveDay } from './journal'

// what the iPhone Shortcut copies, like "fitapp steps=8123 active=412 sleep=7.2 weight=198.4 rhr=58"
export const parseHealth = (raw: string) => {
  const t = raw.trim()
  if (!/fitapp/i.test(t)) return null
  const num = (k: string) => {
    const m = t.match(new RegExp(`${k}\\s*[=:]\\s*([\\d.,]+)`, 'i'))
    if (!m) return undefined
    const n = Number(m[1].replace(/,/g, ''))
    return Number.isFinite(n) && n > 0 ? n : undefined
  }
  const date = t.match(/date\s*[=:]\s*(\d{4}-\d{2}-\d{2})/i)?.[1] ?? dayKey()
  // sleep can come in minutes or hours
  let sleep = num('sleep')
  if (sleep && sleep > 24) sleep = sleep / 60
  const out = { date, steps: num('steps'), active: num('active'), sleep, weight: num('weight'), rhr: num('rhr') }
  return Object.values(out).filter((v) => typeof v === 'number').length ? out : null
}

export const importHealth = async (raw: string) => {
  const h = parseHealth(raw)
  if (!h) return null
  const got: string[] = []
  const patch: Record<string, number> = {}
  if (h.steps) {
    patch.steps = Math.round(h.steps)
    got.push(`${patch.steps.toLocaleString()} steps`)
  }
  if (h.active) {
    patch.active = Math.round(h.active)
    got.push(`${patch.active} active kcal`)
  }
  if (h.sleep) {
    // the check-in uses whole hours from 4 to 10
    patch.sleep = Math.max(4, Math.min(10, Math.round(h.sleep)))
    got.push(`${Math.round(h.sleep * 10) / 10} h sleep`)
  }
  if (h.rhr) {
    patch.restingHr = Math.round(h.rhr)
    got.push(`resting heart ${patch.restingHr}`)
  }
  if (Object.keys(patch).length) await saveDay(h.date, patch)
  if (h.weight && h.weight > 50 && h.weight < 700) {
    const existing = await db.weights.where('date').equals(h.date).first()
    if (!existing) {
      await db.weights.put({ id: uid(), date: h.date, lbs: Math.round(h.weight * 10) / 10, at: Date.now() })
      got.push(`${Math.round(h.weight * 10) / 10} lbs`)
    }
  }
  await db.kv.put({ key: 'healthAt', value: Date.now() })
  return got
}

// reads the clipboard the Shortcut filled, needs a tap first on iPhone
export const pasteHealth = async () => {
  const raw = await navigator.clipboard.readText()
  return importHealth(raw)
}
