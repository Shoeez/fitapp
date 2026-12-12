// reminder server for FitApp: stores push subscriptions and sends scheduled reminders
// Web Push with VAPID (RFC 8292) and aes128gcm payloads (RFC 8291), WebCrypto only

const ORIGIN = 'https://shoeez.github.io'
const SUBJECT = 'https://shoeez.github.io/fitapp/'

const cors = (req) => ({
  'access-control-allow-origin': req.headers.get('origin') === 'http://localhost:4173' ? 'http://localhost:4173' : ORIGIN,
  'access-control-allow-methods': 'GET,POST,OPTIONS',
  'access-control-allow-headers': 'content-type',
})
const json = (req, data, status = 200) => new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json', ...cors(req) } })

const enc = new TextEncoder()
const b64u = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
const unb64u = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4)), (c) => c.charCodeAt(0))
const concat = (...a) => {
  const out = new Uint8Array(a.reduce((n, x) => n + x.length, 0))
  let o = 0
  for (const x of a) {
    out.set(x, o)
    o += x.length
  }
  return out
}
const hmac = async (key, data) => new Uint8Array(await crypto.subtle.sign('HMAC', await crypto.subtle.importKey('raw', key, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']), data))

async function vapidHeader(endpoint, env) {
  const jwk = JSON.parse(env.VAPID_PRIVATE_JWK)
  const key = await crypto.subtle.importKey('jwk', jwk, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign'])
  const head = b64u(enc.encode(JSON.stringify({ typ: 'JWT', alg: 'ES256' })))
  const body = b64u(enc.encode(JSON.stringify({ aud: new URL(endpoint).origin, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: SUBJECT })))
  const sig = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, enc.encode(`${head}.${body}`))
  return `vapid t=${head}.${body}.${b64u(sig)}, k=${env.VAPID_PUBLIC}`
}

async function encrypt(sub, payload) {
  const ua = unb64u(sub.keys.p256dh)
  const auth = unb64u(sub.keys.auth)
  const eph = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits'])
  const asPub = new Uint8Array(await crypto.subtle.exportKey('raw', eph.publicKey))
  const uaKey = await crypto.subtle.importKey('raw', ua, { name: 'ECDH', namedCurve: 'P-256' }, false, [])
  const shared = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: uaKey }, eph.privateKey, 256))
  const prkKey = await hmac(auth, shared)
  const ikm = await hmac(prkKey, concat(enc.encode('WebPush: info\0'), ua, asPub, new Uint8Array([1])))
  const salt = crypto.getRandomValues(new Uint8Array(16))
  const prk = await hmac(salt, ikm)
  const cek = (await hmac(prk, concat(enc.encode('Content-Encoding: aes128gcm\0'), new Uint8Array([1])))).slice(0, 16)
  const nonce = (await hmac(prk, concat(enc.encode('Content-Encoding: nonce\0'), new Uint8Array([1])))).slice(0, 12)
  const key = await crypto.subtle.importKey('raw', cek, 'AES-GCM', false, ['encrypt'])
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce }, key, concat(enc.encode(payload), new Uint8Array([2]))))
  const rs = new Uint8Array([0, 0, 16, 0])
  return concat(salt, rs, new Uint8Array([asPub.length]), asPub, ct)
}

async function push(env, sub, msg) {
  const body = await encrypt(sub, JSON.stringify(msg))
  const res = await fetch(sub.endpoint, {
    method: 'POST',
    headers: { authorization: await vapidHeader(sub.endpoint, env), 'content-encoding': 'aes128gcm', 'content-type': 'application/octet-stream', ttl: '3600', urgency: 'normal', topic: (msg.tag || 'fitapp').slice(0, 32) },
    body,
  })
  return res.status
}

// local clock for a time zone, as minutes since midnight plus the date
const localNow = (tz, now = new Date()) => {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23', weekday: 'short' }).formatToParts(now).map((x) => [x.type, x.value]))
  return { date: `${p.year}-${p.month}-${p.day}`, min: Number(p.hour) * 60 + Number(p.minute), dow: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(p.weekday) }
}
const toMin = (hhmm) => {
  const [h, m] = hhmm.split(':').map(Number)
  return h * 60 + m
}
// true once per window, the cron runs every five minutes
const due = (nowMin, at) => nowMin >= at && nowMin < at + 5

const MEAL_TEXT = {
  breakfast: ['Breakfast time', 'Start with some protein, it makes the rest of the day easier.'],
  lunch: ['Lunch check', 'Haven’t logged lunch yet. Something with protein and veg keeps the afternoon steady.'],
  dinner: ['Dinner', 'Log dinner before you eat, seeing the number first helps.'],
}

function remindersFor(rec, now = new Date()) {
  const r = rec.rem || {}
  const { date, min, dow } = localNow(rec.tz || 'UTC', now)
  const st = rec.status && rec.status.date === date ? rec.status : { meals: [], waterMl: 0, weighed: false, trained: false }
  const out = []
  for (const m of ['breakfast', 'lunch', 'dinner']) {
    const t = r[m]
    if (t && due(min, toMin(t)) && !st.meals.includes(m)) out.push({ title: MEAL_TEXT[m][0], body: MEAL_TEXT[m][1], tag: m, path: '/food' })
  }
  if (r.water && r.water.every) {
    const start = toMin(r.water.from || '09:00')
    const end = toMin(r.water.to || '20:00')
    const step = r.water.every * 60
    if (min >= start && min <= end && (min - start) % step < 5 && min - start >= step) {
      const goal = r.water.goalMl || 2500
      // how far along the day is, so we only nudge when behind
      const expected = goal * ((min - start) / Math.max(1, end - start))
      if (st.waterMl < expected) out.push({ title: 'Water', body: `You’re at ${(st.waterMl / 1000).toFixed(1)} of ${(goal / 1000).toFixed(1)} L. Have a glass now.`, tag: 'water', path: '/food' })
    }
  }
  if (r.weigh && due(min, toMin(r.weigh)) && !st.weighed) out.push({ title: 'Morning weigh in', body: 'Before breakfast, after the bathroom. Same time each day makes the trend honest.', tag: 'weigh', path: '/progress' })
  if (r.workout && r.workout.time && (r.workout.days || []).includes(dow) && due(min, toMin(r.workout.time)) && !st.trained)
    out.push({ title: 'Workout today', body: 'Your session is ready. Even 20 minutes counts.', tag: 'workout', path: '/train' })
  if (r.snack && due(min, toMin(r.snack)) && st.meals.length < 2) out.push({ title: 'Time to eat something', body: 'It’s been a while. A small protein snack now saves you from a huge dinner.', tag: 'snack', path: '/food' })
  return out
}

async function tick(env) {
  const list = await env.SUBS.list({ prefix: 'sub:' })
  for (const k of list.keys) {
    const rec = await env.SUBS.get(k.name, 'json')
    if (!rec) continue
    for (const msg of remindersFor(rec)) {
      const status = await push(env, rec.sub, msg).catch(() => 0)
      // the browser dropped this subscription, forget it
      if (status === 404 || status === 410) {
        await env.SUBS.delete(k.name)
        break
      }
    }
  }
}

const validId = (id) => typeof id === 'string' && /^[a-zA-Z0-9-]{8,64}$/.test(id)
const validKey = (k) => typeof k === 'string' && /^[a-f0-9]{32}$/.test(k)

// the Shortcut can send the Text line, JSON fields or a form, all end up as "fitapp k=v ..."
async function healthText(req) {
  const type = req.headers.get('content-type') || ''
  let raw
  if (type.includes('json')) {
    const b = await req.json().catch(() => null)
    if (!b || typeof b !== 'object') return null
    if (typeof b.text === 'string') raw = b.text
    else raw = 'fitapp ' + Object.entries(b).map(([k, v]) => `${k}=${String(v).trim()}`).join(' ')
  } else if (type.includes('form')) {
    const f = await req.formData().catch(() => null)
    raw = f && String(f.get('text') || '')
  } else raw = await req.text()
  if (!raw || raw.length > 2000 || !/fitapp/i.test(raw)) return null
  return raw.replace(/\s+/g, ' ').trim()
}

const safeDate = (tz) => {
  try {
    return localNow(tz || 'UTC').date
  } catch {
    return localNow('UTC').date
  }
}

// inbox for Health numbers, the Shortcut posts and the app reads on open
async function health(req, url, env) {
  const key = url.searchParams.get('key')
  if (!validKey(key)) return json(req, { error: 'bad key' }, 400)
  const k = `health:${key}`
  if (req.method === 'GET') return json(req, (await env.SUBS.get(k, 'json')) || { days: {} })
  if (req.method !== 'POST') return json(req, { error: 'not found' }, 404)
  const text = await healthText(req)
  if (!text) return json(req, { error: 'expected a line starting with fitapp' }, 400)
  const rec = (await env.SUBS.get(k, 'json')) || { days: {} }
  const date = text.match(/date\s*[=:]\s*(\d{4}-\d{2}-\d{2})/i)?.[1] || url.searchParams.get('date') || safeDate(url.searchParams.get('tz'))
  rec.days[date] = { text: /date\s*[=:]/i.test(text) ? text : `${text} date=${date}`, at: Date.now() }
  // two weeks is plenty, the app keeps its own copy
  for (const d of Object.keys(rec.days).sort().slice(0, -14)) delete rec.days[d]
  rec.at = Date.now()
  await env.SUBS.put(k, JSON.stringify(rec))
  return new Response('Sent to FitApp', { headers: { 'content-type': 'text/plain', ...cors(req) } })
}

export default {
  async fetch(req, env) {
    if (req.method === 'OPTIONS') return new Response(null, { headers: cors(req) })
    const url = new URL(req.url)
    if (url.pathname === '/vapid') return json(req, { key: env.VAPID_PUBLIC })
    if (url.pathname === '/health') return health(req, url, env)
    if (req.method !== 'POST') return json(req, { ok: true, name: 'fitapp reminders' })
    const body = await req.json().catch(() => null)
    if (!body || !validId(body.id)) return json(req, { error: 'bad request' }, 400)
    const key = `sub:${body.id}`
    if (url.pathname === '/subscribe') {
      if (!body.sub || !body.sub.endpoint || !body.sub.keys) return json(req, { error: 'missing subscription' }, 400)
      const prev = (await env.SUBS.get(key, 'json')) || {}
      await env.SUBS.put(key, JSON.stringify({ ...prev, sub: body.sub, tz: body.tz || 'UTC', rem: body.rem || {} }))
      return json(req, { ok: true })
    }
    if (url.pathname === '/status') {
      const prev = await env.SUBS.get(key, 'json')
      if (!prev) return json(req, { error: 'unknown' }, 404)
      await env.SUBS.put(key, JSON.stringify({ ...prev, status: body.status }))
      return json(req, { ok: true })
    }
    if (url.pathname === '/test') {
      const rec = await env.SUBS.get(key, 'json')
      if (!rec) return json(req, { error: 'unknown' }, 404)
      const status = await push(env, rec.sub, { title: 'Reminders are working', body: 'This came from the FitApp server, so scheduled reminders will reach you too.', tag: 'test' })
      return json(req, { ok: status >= 200 && status < 300, status })
    }
    if (url.pathname === '/unsubscribe') {
      await env.SUBS.delete(key)
      return json(req, { ok: true })
    }
    return json(req, { error: 'not found' }, 404)
  },
  async scheduled(_e, env, ctx) {
    ctx.waitUntil(tick(env))
  },
}

export { remindersFor, encrypt, vapidHeader }
