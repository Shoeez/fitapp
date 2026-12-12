import { db, uid } from '../db/db'
import { dayKey } from './date'
import { saveDay } from './journal'
import { PUSH_URL } from './push-config'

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

// private key in the sync link, the Shortcut posts to it and the app reads from it
export const healthKey = async () => {
  const row = await db.kv.get('health-key')
  if (row) return row.value as string
  const key = Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join('')
  await db.kv.put({ key: 'health-key', value: key })
  return key
}

export const healthLink = async () => (PUSH_URL ? `${PUSH_URL}/health?key=${await healthKey()}&tz=${encodeURIComponent(Intl.DateTimeFormat().resolvedOptions().timeZone)}` : '')

// pulls whatever the Shortcut sent since last time, runs on open and when the app comes back
export type SyncResult = { kind: 'nokey' } | { kind: 'error' } | { kind: 'none'; at?: number } | { kind: 'got'; got: string[] }
let pulling = false
export const syncHealth = async (): Promise<SyncResult> => {
  if (!PUSH_URL) return { kind: 'error' }
  const row = await db.kv.get('health-key')
  if (!row) return { kind: 'nokey' }
  if (pulling) return { kind: 'none' }
  pulling = true
  try {
    const res = await fetch(`${PUSH_URL}/health?key=${row.value}`)
    if (!res.ok) return { kind: 'error' }
    const data = (await res.json()) as { days?: Record<string, { text: string; at: number }>; at?: number }
    const seen = ((await db.kv.get('healthPulled'))?.value as number | undefined) ?? 0
    const fresh = Object.entries(data.days ?? {})
      .filter(([, d]) => d.at > seen)
      .sort(([a], [b]) => a.localeCompare(b))
    if (!fresh.length) return { kind: 'none', at: data.at }
    let got: string[] = []
    for (const [, d] of fresh) got = (await importHealth(d.text)) ?? got
    await db.kv.put({ key: 'healthPulled', value: Math.max(...fresh.map(([, d]) => d.at)) })
    await db.kv.put({ key: 'healthAuto', value: Date.now() })
    return { kind: 'got', got }
  } catch {
    return { kind: 'error' }
  } finally {
    pulling = false
  }
}

export const pullHealth = async () => {
  const r = await syncHealth()
  return r.kind === 'got' ? r.got : null
}

// what to tell someone after they tap Sync
export const syncMessage = (r: SyncResult) => {
  if (r.kind === 'got') return r.got.length ? `Got ${r.got.join(', ')}` : 'Synced'
  if (r.kind === 'nokey') return 'Set up the shortcut first, the steps are below'
  if (r.kind === 'error') return 'Couldn’t reach the sync server, check your connection'
  if (!r.at) return 'Nothing from the shortcut yet. Run it once, then tap Sync'
  const mins = Math.round((Date.now() - r.at) / 60000)
  const ago = mins < 1 ? 'just now' : mins < 60 ? `${mins} min ago` : mins < 1440 ? `${Math.round(mins / 60)} h ago` : `${Math.round(mins / 1440)} d ago`
  return `Up to date. The shortcut last sent ${ago}`
}
