import { db, uid } from '../db/db'
import type { MealType } from '../db/types'
import { AiError, askJson, getAi } from './ai'
import { dayKey } from './date'
import { haptic } from './reward'

// Google sign in straight from the phone with your own OAuth client, no server
// the token lives an hour, then a tap signs in again

const SCOPES = ['https://www.googleapis.com/auth/gmail.readonly', 'https://www.googleapis.com/auth/calendar.events.readonly']
const KEY = 'google'

export interface GoogleConf {
  clientId: string
  token?: string
  exp?: number
  email?: string
}

export const redirectUri = () => location.origin + import.meta.env.BASE_URL
export const getGoogle = (): GoogleConf | null => {
  try {
    return JSON.parse(localStorage.getItem(KEY) || 'null')
  } catch {
    return null
  }
}
const setGoogle = (g: GoogleConf | null) => {
  if (g) localStorage.setItem(KEY, JSON.stringify(g))
  else localStorage.removeItem(KEY)
  window.dispatchEvent(new Event('google'))
}
export const saveClientId = (clientId: string) => setGoogle({ ...(getGoogle() ?? {}), clientId: clientId.trim() })
export const signedIn = () => {
  const g = getGoogle()
  return !!g?.token && (g.exp ?? 0) > Date.now() + 60_000
}
export const disconnectGoogle = async () => {
  const g = getGoogle()
  if (g?.token) fetch(`https://oauth2.googleapis.com/revoke?token=${g.token}`, { method: 'POST' }).catch(() => {})
  setGoogle(g ? { clientId: g.clientId } : null)
}

export class NeedSignIn extends Error {}

// leaves the app for Google and comes back to `next`
export const signIn = (next = '/settings') => {
  const g = getGoogle()
  if (!g?.clientId) throw new Error('Add your Google client ID first')
  const nonce = crypto.randomUUID()
  localStorage.setItem('google-state', nonce)
  const q = new URLSearchParams({
    client_id: g.clientId,
    redirect_uri: redirectUri(),
    response_type: 'token',
    scope: SCOPES.join(' '),
    include_granted_scopes: 'true',
    state: `${nonce}|${next}`,
    ...(g.email ? { login_hint: g.email } : { prompt: 'consent' }),
  })
  location.href = `https://accounts.google.com/o/oauth2/v2/auth?${q}`
}

// runs before the router, Google sends the token back in the hash
export const catchRedirect = () => {
  const h = location.hash
  if (!/(^#|&)(access_token|error)=/.test(h)) return
  const p = new URLSearchParams(h.slice(1))
  const [nonce, next = '/settings'] = (p.get('state') ?? '').split('|')
  const ok = nonce && nonce === localStorage.getItem('google-state')
  localStorage.removeItem('google-state')
  const g = getGoogle()
  if (ok && g && p.get('access_token')) {
    setGoogle({ ...g, token: p.get('access_token')!, exp: Date.now() + Number(p.get('expires_in') ?? 3600) * 1000 })
    sessionStorage.setItem('google-back', next)
  } else {
    sessionStorage.setItem('google-error', p.get('error') ?? 'state')
  }
  history.replaceState(null, '', location.pathname + location.search + '#' + (next.startsWith('/') ? next : '/settings'))
}

const gget = async <T>(url: string): Promise<T> => {
  const g = getGoogle()
  if (!g?.token || !signedIn()) throw new NeedSignIn()
  const r = await fetch(url, { headers: { authorization: `Bearer ${g.token}` } }).catch(() => null)
  if (!r) throw new Error('Couldn’t reach Google. Check your connection.')
  if (r.status === 401) {
    setGoogle({ ...g, token: undefined, exp: undefined })
    throw new NeedSignIn()
  }
  if (r.status === 403) throw new Error('Google said no. Turn on the Gmail and Calendar APIs in your Google Cloud project.')
  if (!r.ok) throw new Error(`Google had a problem (${r.status})`)
  return r.json()
}

export const loadEmail = async () => {
  const p = await gget<{ emailAddress: string }>('https://gmail.googleapis.com/gmail/v1/users/me/profile')
  const g = getGoogle()
  if (g) setGoogle({ ...g, email: p.emailAddress })
  return p.emailAddress
}

// gmail

const SENDERS = [
  'ubereats.com', 'uber.com', 'doordash.com', 'grubhub.com', 'postmates.com', 'seamless.com', 'deliveroo', 'just-eat', 'justeat', 'skipthedishes.com',
  'menulog', 'foodpanda', 'talabat', 'careem', 'swiggy', 'zomato', 'wolt.com', 'instacart.com', 'gopuff.com', 'starbucks.com', 'chipotle.com', 'dominos',
  'mcdonalds', 'tacobell.com', 'sweetgreen.com', 'panerabread.com', 'chick-fil-a.com', 'wingstop.com', 'subway.com', 'kfc', 'pizzahut', 'papajohns', 'fiveguys',
]
const QUERY = `newer_than:{days}d -in:spam {${SENDERS.map((s) => `from:${s}`).join(' ')} subject:"order receipt" subject:"your order" subject:"order confirmed"}`

type Part = { mimeType: string; body?: { data?: string }; parts?: Part[] }
const b64 = (s: string) => new TextDecoder().decode(Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0)))
const textOf = (p: Part): { plain: string; html: string } => {
  const out = { plain: '', html: '' }
  const walk = (x: Part) => {
    if (x.body?.data && x.mimeType === 'text/plain') out.plain += b64(x.body.data)
    else if (x.body?.data && x.mimeType === 'text/html') out.html += b64(x.body.data)
    x.parts?.forEach(walk)
  }
  walk(p)
  return out
}
const stripHtml = (h: string) => {
  const doc = new DOMParser().parseFromString(h, 'text/html')
  doc.querySelectorAll('style,script,head').forEach((n) => n.remove())
  return doc.body?.innerText || doc.body?.textContent || ''
}
const tidy = (s: string) =>
  s
    .replace(/https?:\/\/\S+/g, '')
    .replace(/[ \t ]+/g, ' ')
    .replace(/\s*\n\s*/g, '\n')
    .replace(/\n{2,}/g, '\n')
    .trim()

export interface OrderItem {
  name: string
  amount: string
  kcal: number
  protein: number
  carbs: number
  fat: number
}
export interface Order {
  id: string
  date: string
  time: string
  place: string
  meal: MealType
  items: OrderItem[]
}

const num = { type: 'number' }
const ORDERS_SCHEMA = {
  type: 'object',
  properties: {
    orders: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          id: { type: 'string' },
          date: { type: 'string' },
          time: { type: 'string' },
          place: { type: 'string' },
          meal: { type: 'string', enum: ['breakfast', 'lunch', 'dinner', 'snack'] },
          items: {
            type: 'array',
            items: {
              type: 'object',
              properties: { name: { type: 'string' }, amount: { type: 'string' }, kcal: num, protein: num, carbs: num, fat: num },
              required: ['name', 'amount', 'kcal', 'protein', 'carbs', 'fat'],
              additionalProperties: false,
            },
          },
        },
        required: ['id', 'date', 'time', 'place', 'meal', 'items'],
        additionalProperties: false,
      },
    },
  },
  required: ['orders'],
  additionalProperties: false,
}

const ORDERS_SYSTEM = `You read emails from someone's inbox for their calorie tracker and pull out food they ordered to eat.
Keep only restaurant, takeaway, delivery and coffee shop orders that were placed and not cancelled. Skip grocery orders, ads, promos, surveys, refunds and ride receipts.
For each order give the email id you were given, the local date (YYYY-MM-DD) and time (HH:MM, 24 h) it was placed, the place name, and which meal it fits by time: before 10:30 breakfast, 10:30 to 15:30 lunch, 17:00 to 22:00 dinner, anything else snack.
One item per menu item with its quantity in amount, like "2" or "large". Give kcal, protein, carbs and fat for the whole quantity, using the chain's published numbers when you know them and typical restaurant portions otherwise.
Drinks with calories count as items. Skip fees, tips, taxes, utensils and sauces that come free unless they were listed as extras.
If no email is a food order, return an empty list.`

export const scanOrders = async (days = 14) => {
  const cfg = await getAi()
  if (!cfg) throw new AiError('Connect an AI first, it reads the receipts.', 'key')
  const list = await gget<{ messages?: { id: string }[] }>(`https://gmail.googleapis.com/gmail/v1/users/me/messages?maxResults=15&q=${encodeURIComponent(QUERY.replace('{days}', String(days)))}`)
  const ids = (list.messages ?? []).map((m) => m.id)
  const known = await loadOrders()
  const seen = new Set(known.checked)
  const fresh = ids.filter((id) => !seen.has(id))
  if (!fresh.length) return { orders: known.orders, found: 0 }
  const mails = await Promise.all(
    fresh.map(async (id) => {
      const m = await gget<{ id: string; internalDate: string; payload: Part & { headers: { name: string; value: string }[] } }>(`https://gmail.googleapis.com/gmail/v1/users/me/messages/${id}?format=full`)
      const head = (n: string) => m.payload.headers.find((h) => h.name.toLowerCase() === n)?.value ?? ''
      const t = textOf(m.payload)
      const body = tidy(t.plain || stripHtml(t.html)).slice(0, 3500)
      const when = new Date(Number(m.internalDate))
      return `<email id="${m.id}">\nFrom: ${head('from')}\nSubject: ${head('subject')}\nReceived: ${dayKey(when)} ${when.toTimeString().slice(0, 5)}\n\n${body}\n</email>`
    }),
  )
  const out = await askJson<{ orders: Order[] }>(cfg, ORDERS_SYSTEM, mails.join('\n\n'), ORDERS_SCHEMA)
  const found = (out.orders ?? []).filter((o) => fresh.includes(o.id) && o.items?.length && /^\d{4}-\d{2}-\d{2}$/.test(o.date))
  const orders = [...found, ...known.orders].sort((a, b) => (b.date + b.time).localeCompare(a.date + a.time)).slice(0, 40)
  await db.kv.put({ key: 'gmailOrders', value: { ...known, orders, checked: [...fresh, ...known.checked].slice(0, 300), at: Date.now() } })
  return { orders, found: found.length }
}

export interface OrderStore {
  orders: Order[]
  checked: string[]
  logged: string[]
  at: number
}
export const loadOrders = async (): Promise<OrderStore> => ({ orders: [], checked: [], logged: [], at: 0, ...(((await db.kv.get('gmailOrders'))?.value as Partial<OrderStore>) ?? {}) })

export const logOrder = async (o: Order, meal: MealType) => {
  haptic()
  const at = new Date(`${o.date}T${o.time || '12:00'}`).getTime() || Date.now()
  await db.food.bulkAdd(o.items.map((x, i) => ({ id: uid(), date: o.date, meal, name: x.name, serving: x.amount || '1 order', servings: 1, kcal: Math.round(x.kcal), protein: Math.round(x.protein), carbs: Math.round(x.carbs), fat: Math.round(x.fat), at: at + i })))
  const s = await loadOrders()
  await db.kv.put({ key: 'gmailOrders', value: { ...s, logged: [...new Set([o.id, ...s.logged])] } })
}
export const skipOrder = async (id: string) => {
  const s = await loadOrders()
  await db.kv.put({ key: 'gmailOrders', value: { ...s, orders: s.orders.filter((o) => o.id !== id) } })
}

// calendar, so the coach can plan food and training around your day

let calCache: { at: number; text: string } | null = null
export const calendarContext = async () => {
  if (!signedIn()) return ''
  if (calCache && Date.now() - calCache.at < 15 * 60_000) return calCache.text
  try {
    const start = new Date()
    start.setHours(0, 0, 0, 0)
    const end = new Date(start.getTime() + 2 * 86400_000)
    const r = await gget<{ items?: { summary?: string; start: { dateTime?: string; date?: string }; end: { dateTime?: string; date?: string } }[] }>(
      `https://www.googleapis.com/calendar/v3/calendars/primary/events?singleEvents=true&orderBy=startTime&maxResults=25&timeMin=${start.toISOString()}&timeMax=${end.toISOString()}`,
    )
    const hm = (s?: string) => (s ? new Date(s).toTimeString().slice(0, 5) : '')
    const lines = (r.items ?? []).map((e) => {
      const day = dayKey(new Date(e.start.dateTime ?? e.start.date + 'T00:00')) === dayKey() ? 'today' : 'tomorrow'
      return `- ${day} ${e.start.dateTime ? `${hm(e.start.dateTime)}-${hm(e.end.dateTime)}` : 'all day'}: ${e.summary ?? 'busy'}`
    })
    const text = lines.length ? `Google Calendar, today and tomorrow:\n${lines.join('\n')}` : 'Google Calendar: nothing today or tomorrow.'
    calCache = { at: Date.now(), text }
    return text
  } catch {
    return ''
  }
}
