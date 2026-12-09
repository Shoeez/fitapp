import { db } from '../db/db'
import { dayKey } from './date'
import { PUSH_URL, VAPID_PUBLIC } from './push-config'
import { isIOS, isStandalone } from './platform'

export interface Reminders {
  on: boolean
  breakfast: string | null
  lunch: string | null
  dinner: string | null
  snack: string | null
  weigh: string | null
  water: { every: number; from: string; to: string } | null
  workout: { time: string; days: number[] } | null
}

export const DEFAULT_REMINDERS: Reminders = {
  on: false,
  breakfast: '08:30',
  lunch: '12:45',
  dinner: '18:30',
  snack: '15:30',
  weigh: '07:30',
  water: { every: 2, from: '09:00', to: '20:00' },
  workout: { time: '17:30', days: [1, 3, 5] },
}

export const serverReady = () => !!PUSH_URL && !!VAPID_PUBLIC
export const pushSupported = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window
// iPhone only allows notifications once the app is on the home screen
export const needsInstall = () => isIOS() && !isStandalone()

const deviceId = async () => {
  const row = await db.kv.get('device-id')
  if (row) return row.value as string
  const id = crypto.randomUUID()
  await db.kv.put({ key: 'device-id', value: id })
  return id
}

export const loadReminders = async (): Promise<Reminders> => ({ ...DEFAULT_REMINDERS, ...(((await db.kv.get('reminders'))?.value as Partial<Reminders>) ?? {}) })

const post = (path: string, body: unknown) => fetch(PUSH_URL + path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })

const urlKey = (s: string) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4)), (c) => c.charCodeAt(0))

export async function enableReminders(rem: Reminders, waterGoalMl: number) {
  if (!pushSupported()) throw new Error('This browser can’t show notifications')
  const perm = await Notification.requestPermission()
  if (perm !== 'granted') throw new Error('Notifications are turned off for this app. You can allow them in Settings.')
  const reg = await navigator.serviceWorker.ready
  await db.kv.put({ key: 'reminders', value: { ...rem, on: true } })
  if (!serverReady()) return 'local'
  const sub = (await reg.pushManager.getSubscription()) ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlKey(VAPID_PUBLIC) }))
  const res = await post('/subscribe', {
    id: await deviceId(),
    sub: sub.toJSON(),
    tz: Intl.DateTimeFormat().resolvedOptions().timeZone,
    rem: { ...rem, water: rem.water && { ...rem.water, goalMl: waterGoalMl } },
  })
  if (!res.ok) throw new Error('Couldn’t reach the reminder server')
  await syncStatus()
  return 'server'
}

export async function disableReminders() {
  const rem = await loadReminders()
  await db.kv.put({ key: 'reminders', value: { ...rem, on: false } })
  if (serverReady()) await post('/unsubscribe', { id: await deviceId() }).catch(() => {})
  const reg = await navigator.serviceWorker?.ready
  await (await reg?.pushManager.getSubscription())?.unsubscribe()
}

// shown straight from the phone, proves permission and the banner look
export async function localTest() {
  const perm = await Notification.requestPermission()
  if (perm !== 'granted') throw new Error('Notifications are turned off for this app')
  const reg = await navigator.serviceWorker.ready
  await reg.showNotification('This is a reminder', { body: 'Notifications work on this phone. Scheduled ones come from the reminder server.', tag: 'local-test', icon: `${import.meta.env.BASE_URL}icons/icon-192.png` })
}

// goes out from the server and back, the real path scheduled reminders take
export async function serverTest() {
  const res = await post('/test', { id: await deviceId() })
  const data = await res.json().catch(() => ({}))
  if (!res.ok || !data.ok) throw new Error('The server couldn’t deliver it. Try turning reminders off and on again.')
}

// tells the server what is already done today so it skips those reminders
let timer: ReturnType<typeof setTimeout> | undefined
export function syncStatus() {
  clearTimeout(timer)
  return new Promise<void>((resolve) => {
    timer = setTimeout(async () => {
      try {
        const rem = await loadReminders()
        if (!rem.on || !serverReady()) return resolve()
        const date = dayKey()
        const [food, water, weight, sessions] = await Promise.all([
          db.food.where('date').equals(date).toArray(),
          db.water.get(date),
          db.weights.where('date').equals(date).first(),
          db.sessions.where('startedAt').above(new Date(date + 'T00:00').getTime()).toArray(),
        ])
        await post('/status', {
          id: await deviceId(),
          status: { date, meals: [...new Set(food.map((f) => f.meal))], waterMl: water?.ml ?? 0, weighed: !!weight, trained: sessions.some((s) => s.status === 'done') },
        })
      } catch {
        // offline is fine, the next change syncs again
      }
      resolve()
    }, 1500)
  })
}
